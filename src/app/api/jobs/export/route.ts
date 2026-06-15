import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const campaignId = searchParams.get('campaignId');

    const where: { campaignId?: string } = {};
    if (campaignId) {
      where.campaignId = campaignId;
    }

    const jobs = await prisma.job.findMany({
      where,
      orderBy: [
        { createdAt: 'desc' },
      ],
    });

    // Generate CSV contents
    const headers = [
      'Job Title',
      'Company Name',
      'Location',
      'Source Type',
      'Posted Within',
      'Employment Type',
      'Workplace Type',
      'Application Type',
      'LinkedIn URL'
    ];
    
    const escapeCsv = (val: unknown) => {
      if (val === null || val === undefined) return '';
      const stringified = String(val);
      const escaped = stringified.replace(/"/g, '""');
      if (escaped.includes('"') || escaped.includes(',') || escaped.includes('\n') || escaped.includes('\r')) {
        return `"${escaped}"`;
      }
      return escaped;
    };

    const csvRows = [];
    csvRows.push(headers.join(','));

    for (const job of jobs) {
      const row = [
        escapeCsv(job.title),
        escapeCsv(job.companyName),
        escapeCsv(job.location),
        escapeCsv(job.sourceType),
        escapeCsv(job.postedWithin),
        escapeCsv(job.employmentType),
        escapeCsv(job.workplaceType),
        escapeCsv(job.applicationType),
        escapeCsv(job.linkedinUrl),
      ];
      csvRows.push(row.join(','));
    }

    const csvContent = csvRows.join('\n');

    return new Response(csvContent, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="jobs_${campaignId || 'all'}.csv"`,
      },
    });
  } catch (error) {
    console.error('Failed to export jobs CSV:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
