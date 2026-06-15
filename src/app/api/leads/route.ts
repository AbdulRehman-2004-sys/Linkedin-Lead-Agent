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

    return NextResponse.json(leads);
  } catch (error) {
    console.error('Failed to fetch leads:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
