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

    const leads = await prisma.lead.findMany({
      where,
      orderBy: [
        { score: 'desc' },
        { createdAt: 'desc' },
      ],
    });

    // Generate CSV contents
    const headers = ['Name', 'Title', 'Company', 'Score', 'LinkedIn URL', 'Outreach Message'];
    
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

    for (const lead of leads) {
      const row = [
        escapeCsv(lead.name),
        escapeCsv(lead.title),
        escapeCsv(lead.company),
        escapeCsv(lead.score),
        escapeCsv(lead.linkedinUrl),
        escapeCsv(lead.message),
      ];
      csvRows.push(row.join(','));
    }

    const csvContent = csvRows.join('\n');

    return new Response(csvContent, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="leads_${campaignId || 'all'}.csv"`,
      },
    });
  } catch (error) {
    console.error('Failed to export CSV:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
