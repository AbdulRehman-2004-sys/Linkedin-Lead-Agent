import OpenAI from 'openai';

interface IcpCriteria {
  role?: string;
  industry?: string;
  location?: string;
  keywords?: string;
}

export interface ProcessedLead {
  name: string | null;
  title: string | null;
  company: string | null;
  score: number;
  message: string | null;
}

export async function processLeadWithAI(
  title: string,
  snippet: string,
  url: string,
  icp: IcpCriteria
): Promise<ProcessedLead> {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    console.warn('OPENAI_API_KEY is not set. Returning mock parsed data.');
    const mockScore = Math.floor(Math.random() * 50) + 50; // 50 to 100
    
    let mockName = 'Lead Name';
    let mockTitle = icp.role || 'Professional';
    let mockCompany = icp.industry ? `${icp.industry} Corp` : 'Company';

    const titleParts = title.split(/[|-]/).map(p => p.trim());
    if (titleParts.length > 0 && titleParts[0]) {
      mockName = titleParts[0];
    }
    if (titleParts.length > 1 && titleParts[1]) {
      mockTitle = titleParts[1];
    }
    if (titleParts.length > 2 && titleParts[2] && !titleParts[2].toLowerCase().includes('linkedin')) {
      mockCompany = titleParts[2];
    }

    return {
      name: mockName,
      title: mockTitle,
      company: mockCompany,
      score: mockScore,
      message: `Hi ${mockName},\n\nI noticed your profile as a ${mockTitle} at ${mockCompany}. I'd love to connect and discuss your work in the ${icp.industry || 'industry'} space!`,
    };
  }

  const openai = new OpenAI({ apiKey });

  const systemInstruction = `You are an expert lead generation assistant. Your task is to analyze Google Search result metadata for a LinkedIn profile and match it against an Ideal Customer Profile (ICP).

You must return a JSON object with the following fields:
- name: Full Name of the person, or null if cannot be determined
- title: Professional title/role, or null if cannot be determined
- company: Current company name, or null if cannot be determined
- score: 0-100 (integer score of how well they match the ICP. 100 is perfect match, 0 is no match)
- reason: Brief 1-sentence explanation for the score
- message: A short, highly personalized, 2-sentence outreach message on LinkedIn targeting this lead based on their profile data and the ICP.

Do not make up information. If a field (like name or company) is completely missing from the title and snippet, return null.
For the outreach message, keep it friendly, human-written (not robotic), and under 300 characters. Address them by their first name if possible.`;

  const userPrompt = `ICP (Ideal Customer Profile) Criteria:
Role: ${icp.role || 'Any'}
Industry: ${icp.industry || 'Any'}
Location: ${icp.location || 'Any'}
Keywords: ${icp.keywords || 'Any'}

Lead Google Search Metadata:
Title: ${title}
Snippet: ${snippet}
URL: ${url}`;

  let attempts = 0;
  const maxAttempts = 4;
  const baseDelay = 4000; // 4 seconds base backoff delay

  while (attempts < maxAttempts) {
    try {
      attempts++;
      const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: userPrompt }
        ],
        response_format: { type: 'json_object' }
      });

      const text = response.choices[0]?.message?.content;
      if (!text) {
        throw new Error('Empty response from OpenAI');
      }

      const result = JSON.parse(text);
      return {
        name: result.name || null,
        title: result.title || null,
        company: result.company || null,
        score: typeof result.score === 'number' ? result.score : 0,
        message: result.message || null,
      };
    } catch (error: unknown) {
      const err = error as { status?: number; message?: string };
      const isRateLimit = err?.status === 429 || 
                          String(err?.message || '').includes('429') || 
                          String(err?.message || '').toLowerCase().includes('quota') ||
                          String(err?.message || '').toLowerCase().includes('rate limit');

      if (isRateLimit && attempts < maxAttempts) {
        const waitTime = baseDelay * attempts;
        console.warn(`[OpenAI Rate Limit] Attempt ${attempts} failed. Waiting ${waitTime}ms before retrying...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
        continue;
      }

      console.error('Error calling OpenAI for lead processing:', error);
      throw new Error(`OpenAI processing failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  throw new Error('OpenAI processing failed: Max retries exceeded');
}

export interface JobIcpCriteria {
  job_title: string;
  location?: string;
  posted_within?: string;
  source_type?: string;
  employment_type?: string;
  workplace_type?: string;
  application_type?: string;
}

export interface ProcessedJob {
  title: string | null;
  company_name: string | null;
  location: string | null;
  source_type: string;
  posted_within: string;
  employment_type: string;
  workplace_type: string;
  application_type: string;
  linkedin_url: string;
}

export function determineSourceType(url: string, defaultType: string = 'official_jobs'): string {
  if (url.includes('/jobs/')) return 'official_jobs';
  if (url.includes('/posts/')) return 'people_hiring_posts';
  if (url.includes('/company/')) return 'company_hiring_posts';
  return defaultType;
}

export async function processJobWithAI(
  title: string,
  snippet: string,
  url: string,
  icp: JobIcpCriteria
): Promise<ProcessedJob> {
  const apiKey = process.env.OPENAI_API_KEY;
  const determinedSource = determineSourceType(url, icp.source_type === 'all' ? 'official_jobs' : icp.source_type);

  if (!apiKey) {
    console.warn('OPENAI_API_KEY is not set. Returning mock parsed job data.');
    
    let mockTitle = icp.job_title || 'Software Engineer';
    let mockCompany = 'TechCorp';
    let mockLocation = icp.location || 'Remote';

    const titleParts = title.split(/[|-]/).map(p => p.trim());
    if (titleParts.length > 0 && titleParts[0]) {
      mockTitle = titleParts[0];
    }
    if (titleParts.length > 1 && titleParts[1]) {
      mockCompany = titleParts[1];
    }
    if (titleParts.length > 2 && titleParts[2]) {
      mockLocation = titleParts[2];
    }

    return {
      title: mockTitle,
      company_name: mockCompany,
      location: mockLocation,
      source_type: determinedSource,
      posted_within: icp.posted_within || 'any',
      employment_type: icp.employment_type || 'full_time',
      workplace_type: icp.workplace_type || 'remote',
      application_type: icp.application_type || 'all',
      linkedin_url: url,
    };
  }

  const openai = new OpenAI({ apiKey });

  const systemInstruction = `You are an expert job parsing assistant. Your task is to analyze Google Search result metadata for a LinkedIn job posting or hiring post and extract the job details.

You must return a JSON object with the following fields:
- title: Job title/role (e.g. "Frontend Developer"), or null if cannot be determined
- company_name: Name of the hiring company, or null if cannot be determined
- location: Job location (e.g. "Lahore, Pakistan" or "Remote"), or null if cannot be determined
- employment_type: Extracted/inferred employment type. Must be one of: "full_time", "part_time", "contract", "internship", "temporary", or default to "${icp.employment_type || 'full_time'}" if not mentioned.
- workplace_type: Extracted/inferred workplace type. Must be one of: "remote", "hybrid", "on_site", or default to "${icp.workplace_type || 'remote'}" if not mentioned.
- application_type: Extracted/inferred application type. Must be one of: "easy_apply", "external_apply", or default to "${icp.application_type || 'external_apply'}" if not mentioned.

Do not make up information. If a field like company_name is completely missing from the title and snippet, return null.`;

  const userPrompt = `Target Job Search Criteria:
Job Title: ${icp.job_title}
Location: ${icp.location || 'Any'}
Source Type: ${icp.source_type || 'All'}
Employment Type: ${icp.employment_type || 'Any'}
Workplace Type: ${icp.workplace_type || 'Any'}
Application Type: ${icp.application_type || 'Any'}

Job Google Search Metadata:
Title: ${title}
Snippet: ${snippet}
URL: ${url}`;

  let attempts = 0;
  const maxAttempts = 4;
  const baseDelay = 4000;

  while (attempts < maxAttempts) {
    try {
      attempts++;
      const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: userPrompt }
        ],
        response_format: { type: 'json_object' }
      });

      const text = response.choices[0]?.message?.content;
      if (!text) {
        throw new Error('Empty response from OpenAI');
      }

      const result = JSON.parse(text);
      return {
        title: result.title || null,
        company_name: result.company_name || null,
        location: result.location || null,
        source_type: determinedSource,
        posted_within: icp.posted_within || 'any',
        employment_type: result.employment_type || icp.employment_type || 'full_time',
        workplace_type: result.workplace_type || icp.workplace_type || 'remote',
        application_type: result.application_type || icp.application_type || 'external_apply',
        linkedin_url: url,
      };
    } catch (error: unknown) {
      const err = error as { status?: number; message?: string };
      const isRateLimit = err?.status === 429 || 
                          String(err?.message || '').includes('429') || 
                          String(err?.message || '').toLowerCase().includes('quota') ||
                          String(err?.message || '').toLowerCase().includes('rate limit');

      if (isRateLimit && attempts < maxAttempts) {
        const waitTime = baseDelay * attempts;
        console.warn(`[OpenAI Rate Limit] Attempt ${attempts} failed. Waiting ${waitTime}ms before retrying...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
        continue;
      }

      console.error('Error calling OpenAI for job processing:', error);
      throw new Error(`OpenAI job processing failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  throw new Error('OpenAI job processing failed: Max retries exceeded');
}

