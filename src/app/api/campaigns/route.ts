import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { generateQueryVariations, generateJobQueryVariations, searchLeadsPage } from '@/lib/services/search';
import { processLeadWithAI, processJobWithAI } from '@/lib/services/openai';
import { z } from 'zod';

const campaignSchema = z.object({
  type: z.enum(['people', 'jobs']).default('people'),
  // People fields
  role: z.string().optional(),
  industry: z.string().optional(),
  location: z.string().optional(),
  keywords: z.string().optional(),
  minimum_score: z.coerce.number().int().min(0).max(100).default(70),
  
  // Job fields
  job_title: z.string().optional(),
  posted_within: z.string().optional(),
  source_type: z.string().optional(),
  employment_type: z.string().optional(),
  workplace_type: z.string().optional(),
  application_type: z.string().optional(),

  // Common fields
  lead_count: z.coerce.number().int().positive().default(50),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const icp = campaignSchema.parse(body);

    // 1. Create a campaign
    const campaign = await prisma.campaign.create({
      data: {
        icpJson: JSON.stringify(icp),
      },
    });

    if (icp.type === 'jobs') {
      // 2. Generate Google X-Ray Search Queries for Jobs
      const queries = generateJobQueryVariations({
        job_title: icp.job_title || '',
        location: icp.location,
        source_type: icp.source_type || 'all',
      });
      console.log(`Generated ${queries.length} job query variations.`);

      // 3. Job Collection Loop
      const savedJobs = [];
      const processedUrlsInRun = new Set<string>();

      const maxQueryAttempts = 20;
      const resultsPerPage = 10;
      const maxPagesPerQuery = 5;
      let queryAttempt = 0;

      for (const query of queries) {
        if (savedJobs.length >= icp.lead_count) {
          break;
        }
        if (queryAttempt >= maxQueryAttempts) {
          break;
        }

        queryAttempt++;
        console.log(`[Job Attempt ${queryAttempt}/${maxQueryAttempts}] Running query: "${query}"`);

        let page = 0;

        while (page < maxPagesPerQuery && savedJobs.length < icp.lead_count) {
          const offset = page * resultsPerPage;
          let pageResults = [];
          try {
            pageResults = await searchLeadsPage(query, offset, resultsPerPage, 'jobs', icp.posted_within);
          } catch (searchErr) {
            console.error(`Search failed on job query "${query}" page ${page + 1}:`, searchErr);
            break; // Move to next query variation
          }

          if (pageResults.length === 0) {
            console.log(`No search results returned on page ${page + 1} for job query: "${query}"`);
            break; // Stop paginating this query
          }

          let newResultsInPageCount = 0;

          for (const result of pageResults) {
            if (savedJobs.length >= icp.lead_count) {
              break;
            }

            const cleanUrl = result.url;
            if (!cleanUrl) continue;

            // Skip if already seen in this run
            if (processedUrlsInRun.has(cleanUrl)) {
              continue;
            }
            processedUrlsInRun.add(cleanUrl);
            newResultsInPageCount++;

            // Skip if already exists in database
            const existingJob = await prisma.job.findUnique({
              where: { linkedinUrl: cleanUrl },
            });
            if (existingJob) {
              console.log(`Job with URL ${cleanUrl} already exists in DB. Skipping.`);
              continue;
            }

            try {
              // Process job details with OpenAI
              const aiResult = await processJobWithAI(
                result.title,
                result.snippet,
                cleanUrl,
                {
                  job_title: icp.job_title || '',
                  location: icp.location,
                  posted_within: icp.posted_within,
                  source_type: icp.source_type,
                  employment_type: icp.employment_type,
                  workplace_type: icp.workplace_type,
                  application_type: icp.application_type,
                }
              );

              // Strict validation checking (casing & spacing independent)
              const norm = (str: string | null | undefined) => String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
              const matchEmployment = !icp.employment_type || norm(aiResult.employment_type) === norm(icp.employment_type);
              const matchWorkplace = !icp.workplace_type || norm(aiResult.workplace_type) === norm(icp.workplace_type);
              const matchApplication = !icp.application_type || icp.application_type === 'all' || norm(aiResult.application_type) === norm(icp.application_type);

              if (!matchEmployment || !matchWorkplace || !matchApplication) {
                console.log(`Job ${cleanUrl} skipped: doesn't match strict criteria. (Extracted workplace: ${aiResult.workplace_type} vs expected: ${icp.workplace_type}, Extracted employment: ${aiResult.employment_type} vs expected: ${icp.employment_type}).`);
                continue;
              }

              // Save Job to DB
              const savedJob = await prisma.job.create({
                data: {
                  title: aiResult.title,
                  companyName: aiResult.company_name,
                  location: aiResult.location,
                  sourceType: aiResult.source_type,
                  postedWithin: aiResult.posted_within,
                  employmentType: aiResult.employment_type,
                  workplaceType: aiResult.workplace_type,
                  applicationType: aiResult.application_type,
                  linkedinUrl: cleanUrl,
                  campaignId: campaign.id,
                },
              });
              savedJobs.push(savedJob);
              console.log(`[Job ${savedJobs.length}/${icp.lead_count}] Saved: ${aiResult.title} at ${aiResult.company_name}`);
            } catch (err) {
              console.error(`Error processing job ${cleanUrl}:`, err);
            } finally {
              // Add a small 2-second rate limit guard delay between processing each candidate
              await new Promise(resolve => setTimeout(resolve, 2000));
            }
          }

          // If no new/unprocessed leads were found on this page, stop paginating this query
          if (newResultsInPageCount === 0) {
            console.log(`No new results found on page ${page + 1} for job query: "${query}". Stopping pagination.`);
            break;
          }

          page++;
        }
      }

      const targetReached = savedJobs.length >= icp.lead_count;

      return NextResponse.json({
        campaign,
        jobs: savedJobs,
        requested: icp.lead_count,
        found: savedJobs.length,
        status: targetReached ? 'success' : 'partial_results',
        reason: targetReached ? undefined : 'SERPAPI results exhausted or insufficient matches'
      });

    } else {
      // 2. Generate Google X-Ray Search Queries for People
      const queries = generateQueryVariations(icp);
      console.log(`Generated ${queries.length} query variations for diversification.`);

      // 3. Lead Collection Loop
      const savedLeads = [];
      const processedUrlsInRun = new Set<string>();

      const maxQueryAttempts = 20;
      const resultsPerPage = 10;
      const maxPagesPerQuery = 5;
      let queryAttempt = 0;

      for (const query of queries) {
        if (savedLeads.length >= icp.lead_count) {
          break;
        }
        if (queryAttempt >= maxQueryAttempts) {
          break;
        }

        queryAttempt++;
        console.log(`[Attempt ${queryAttempt}/${maxQueryAttempts}] Running query: "${query}"`);

        let page = 0;

        while (page < maxPagesPerQuery && savedLeads.length < icp.lead_count) {
          const offset = page * resultsPerPage;
          let pageResults = [];
          try {
            pageResults = await searchLeadsPage(query, offset, resultsPerPage);
          } catch (searchErr) {
            console.error(`Search failed on query "${query}" page ${page + 1}:`, searchErr);
            break; // Move to next query variation
          }

          if (pageResults.length === 0) {
            console.log(`No search results returned on page ${page + 1} for query: "${query}"`);
            break; // Stop paginating this query
          }

          let newResultsInPageCount = 0;

          for (const result of pageResults) {
            if (savedLeads.length >= icp.lead_count) {
              break;
            }

            const cleanUrl = result.url;
            if (!cleanUrl) continue;

            // Skip if already seen in this run
            if (processedUrlsInRun.has(cleanUrl)) {
              continue;
            }
            processedUrlsInRun.add(cleanUrl);
            newResultsInPageCount++;

            // Skip if already exists in database
            const existingLead = await prisma.lead.findUnique({
              where: { linkedinUrl: cleanUrl },
            });
            if (existingLead) {
              console.log(`Lead with URL ${cleanUrl} already exists in DB. Skipping.`);
              continue;
            }

            try {
              // Process lead details and fit score with OpenAI
              const aiResult = await processLeadWithAI(
                result.title,
                result.snippet,
                cleanUrl,
                icp
              );

              // Strictly filter by minimum score
              if (aiResult.score < icp.minimum_score) {
                console.log(`Lead ${cleanUrl} score ${aiResult.score} is below minimum ${icp.minimum_score}. Skipping.`);
                continue;
              }

              // Save Lead to DB
              const savedLead = await prisma.lead.create({
                data: {
                  name: aiResult.name,
                  title: aiResult.title,
                  company: aiResult.company,
                  linkedinUrl: cleanUrl,
                  score: aiResult.score,
                  message: aiResult.message,
                  campaignId: campaign.id,
                },
              });
              savedLeads.push(savedLead);
              console.log(`[Lead ${savedLeads.length}/${icp.lead_count}] Saved: ${aiResult.name} (${aiResult.score}%)`);
            } catch (err) {
              console.error(`Error processing lead ${cleanUrl}:`, err);
            } finally {
              // Add a small 2-second rate limit guard delay between processing each candidate
              await new Promise(resolve => setTimeout(resolve, 2000));
            }
          }

          // If no new/unprocessed leads were found on this page, stop paginating this query
          if (newResultsInPageCount === 0) {
            console.log(`No new results found on page ${page + 1} for query: "${query}". Stopping pagination.`);
            break;
          }

          page++;
        }
      }

      const targetReached = savedLeads.length >= icp.lead_count;

      return NextResponse.json({
        campaign,
        leads: savedLeads,
        requested: icp.lead_count,
        found: savedLeads.length,
        status: targetReached ? 'success' : 'partial_results',
        reason: targetReached ? undefined : 'SERPAPI results exhausted or insufficient matches'
      });
    }
  } catch (error: unknown) {
    console.error('Campaign creation failed:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function GET() {
  try {
    const campaigns = await prisma.campaign.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: { leads: true, jobs: true },
        },
      },
    });
    return NextResponse.json(campaigns);
  } catch (error) {
    console.error('Failed to fetch campaigns:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

