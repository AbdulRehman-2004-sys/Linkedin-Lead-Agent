import { cleanLinkedInUrl } from './url-utils';

export interface SearchResult {
  title: string;
  snippet: string;
  url: string;
}

export function buildXRayQuery(params: {
  role?: string;
  industry?: string;
  location?: string;
  keywords?: string;
}): string {
  let query = 'site:linkedin.com/in';
  
  if (params.role) {
    query += ` "${params.role}"`;
  }
  if (params.industry) {
    query += ` "${params.industry}"`;
  }
  if (params.location) {
    query += ` "${params.location}"`;
  }
  if (params.keywords) {
    const kwArray = params.keywords.split(',').map((k) => k.trim()).filter(Boolean);
    kwArray.forEach((kw) => {
      query += ` "${kw}"`;
    });
  }
  
  return query;
}

export function generateQueryVariations(icp: {
  role?: string;
  industry?: string;
  location?: string;
  keywords?: string;
}): string[] {
  const queries: string[] = [];
  
  const baseRole = icp.role || '';
  const baseIndustry = icp.industry || '';
  const baseLocation = icp.location || '';
  const kwList = icp.keywords ? icp.keywords.split(',').map(k => k.trim()).filter(Boolean) : [];

  // Define role groups for rotation
  const roleGroups = [
    ['founder', 'ceo', 'co-founder', 'cto', 'owner', 'executive'],
    ['sdr', 'bdr', 'sales', 'account executive', 'sales director'],
    ['engineer', 'developer', 'software engineer', 'cto', 'tech lead'],
    ['marketing', 'cmo', 'growth', 'growth marketer']
  ];

  // Find if baseRole matches any group
  let targetRoles: string[] = baseRole ? [baseRole] : [];
  if (baseRole) {
    const matchedGroup = roleGroups.find(group => 
      group.some(role => baseRole.toLowerCase().includes(role.toLowerCase()))
    );
    if (matchedGroup) {
      // Put baseRole first, then others from the group (deduplicated)
      const groupOthers = matchedGroup.filter(role => !baseRole.toLowerCase().includes(role.toLowerCase()));
      targetRoles = [...targetRoles, ...groupOthers];
    }
  } else {
    // If no role is specified, default to tech startup leadership roles
    targetRoles = ['founder', 'ceo', 'co-founder', 'cto'];
  }

  // Define keyword rotations if no keywords/industries are specified, or as additions
  const keywordRotations = ['AI', 'automation', 'SaaS', 'agents', 'software', 'tech', 'startup'];
  let targetKeywords: string[] = [...kwList];
  if (baseIndustry) {
    targetKeywords.push(baseIndustry);
  }
  targetKeywords = Array.from(new Set(targetKeywords.filter(Boolean)));

  // Helper to construct query string
  const makeQuery = (roleStr: string, kws: string[]) => {
    let q = 'site:linkedin.com/in';
    if (roleStr) {
      q += ` "${roleStr}"`;
    }
    if (baseLocation) {
      q += ` "${baseLocation}"`;
    }
    kws.forEach(kw => {
      q += ` "${kw}"`;
    });
    return q;
  };

  // 1. Primary combinations: Target roles + all current keywords
  for (const r of targetRoles) {
    queries.push(makeQuery(r, targetKeywords));
  }

  // 2. Diversified combinations: Role + subset of keywords (for variety/broader reach)
  if (targetKeywords.length > 1) {
    for (const r of targetRoles) {
      for (const kw of targetKeywords) {
        queries.push(makeQuery(r, [kw]));
      }
    }
  }

  // 3. Diversified combinations with alternate keywords (e.g. AI, automation, SaaS)
  const alternateKws = keywordRotations.filter(k => !targetKeywords.some(tk => tk.toLowerCase() === k.toLowerCase()));
  for (const r of targetRoles.slice(0, 3)) { // restrict to top 3 roles to avoid query explosion
    for (const alt of alternateKws.slice(0, 4)) {
      queries.push(makeQuery(r, [alt]));
    }
  }

  // Deduplicate queries
  return Array.from(new Set(queries));
}

export async function searchLeadsPage(
  query: string,
  offset: number = 0,
  num: number = 10,
  type: 'people' | 'jobs' = 'people',
  postedWithin?: string
): Promise<SearchResult[]> {
  const serpapiApiKey = process.env.SERPAPI_API_KEY;
  const googleApiKey = process.env.GOOGLE_API_KEY;
  const googleCseId = process.env.GOOGLE_CSE_ID;

  if (serpapiApiKey) {
    return fetchSerpApiPage(query, serpapiApiKey, offset, num, type, postedWithin);
  } else if (googleApiKey && googleCseId) {
    return fetchGoogleCsePage(query, googleApiKey, googleCseId, offset, num, type, postedWithin);
  } else {
    throw new Error(
      'Missing API Credentials. Please set either SERPAPI_API_KEY or both GOOGLE_API_KEY and GOOGLE_CSE_ID in your .env file.'
    );
  }
}

async function fetchSerpApiPage(
  query: string,
  apiKey: string,
  offset: number,
  num: number,
  type: 'people' | 'jobs' = 'people',
  postedWithin?: string
): Promise<SearchResult[]> {
  const url = new URL('https://serpapi.com/search.json');
  url.searchParams.set('engine', 'google');
  url.searchParams.set('q', query);
  url.searchParams.set('api_key', apiKey);
  url.searchParams.set('start', offset.toString());
  url.searchParams.set('num', num.toString());

  if (postedWithin && postedWithin !== 'any') {
    let qdr = '';
    if (postedWithin === '24h') qdr = 'd';
    else if (postedWithin === '3d') qdr = 'd3';
    else if (postedWithin === '7d') qdr = 'w';
    else if (postedWithin === '30d') qdr = 'm';
    
    if (qdr) {
      url.searchParams.set('as_qdr', qdr);
    }
  }

  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`SerpAPI error: ${res.status} ${res.statusText}`);
  }

  const data = await res.json();
  const rawResults = data.organic_results || [];
  
  const results: SearchResult[] = [];
  const processedUrls = new Set<string>();

  for (const item of rawResults) {
    const cleanUrl = cleanLinkedInUrl(item.link || '', type);
    if (cleanUrl && !processedUrls.has(cleanUrl)) {
      processedUrls.add(cleanUrl);
      results.push({
        title: item.title || '',
        snippet: item.snippet || '',
        url: cleanUrl,
      });
    }
  }

  return results;
}

async function fetchGoogleCsePage(
  query: string,
  apiKey: string,
  cseId: string,
  offset: number,
  num: number,
  type: 'people' | 'jobs' = 'people',
  postedWithin?: string
): Promise<SearchResult[]> {
  const url = new URL('https://www.googleapis.com/customsearch/v1');
  url.searchParams.set('key', apiKey);
  url.searchParams.set('cx', cseId);
  url.searchParams.set('q', query);
  url.searchParams.set('num', num.toString());
  // Google CSE start parameter is 1-based index
  const start = offset + 1;
  url.searchParams.set('start', start.toString());

  if (postedWithin && postedWithin !== 'any') {
    let qdr = '';
    if (postedWithin === '24h') qdr = 'd';
    else if (postedWithin === '3d') qdr = 'd3';
    else if (postedWithin === '7d') qdr = 'w';
    else if (postedWithin === '30d') qdr = 'm';
    
    if (qdr) {
      url.searchParams.set('as_qdr', qdr);
    }
  }

  const res = await fetch(url.toString());
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    const message = errorData.error?.message || res.statusText;
    let customMessage = `Google CSE error: ${res.status} - ${message}`;
    if (res.status === 403 && (message.toLowerCase().includes('custom search') || message.toLowerCase().includes('access'))) {
      customMessage += ' (Tip: You must enable the "Custom Search API" in your Google Cloud Console at https://console.cloud.google.com/apis/library/customsearch.googleapis.com for this API key project)';
    }
    throw new Error(customMessage);
  }

  const data = await res.json();
  const items = data.items || [];
  
  const results: SearchResult[] = [];
  const processedUrls = new Set<string>();

  for (const item of items) {
    const cleanUrl = cleanLinkedInUrl(item.link || '', type);
    if (cleanUrl && !processedUrls.has(cleanUrl)) {
      processedUrls.add(cleanUrl);
      results.push({
        title: item.title || '',
        snippet: item.snippet || '',
        url: cleanUrl,
      });
    }
  }

  return results;
}


export function generateJobQueryVariations(params: {
  job_title: string;
  location?: string;
  source_type: string;
}): string[] {
  const queries: string[] = [];
  const jobTitle = params.job_title || '';
  const loc = params.location ? ` "${params.location}"` : '';

  const getQueryForType = (type: string) => {
    if (type === 'official_jobs') {
      return `site:linkedin.com/jobs "${jobTitle}"${loc}`;
    } else if (type === 'people_hiring_posts') {
      return `site:linkedin.com/posts "hiring" "${jobTitle}"${loc}`;
    } else if (type === 'company_hiring_posts') {
      return `site:linkedin.com/company "hiring" "${jobTitle}"${loc}`;
    }
    return '';
  };

  if (params.source_type === 'all') {
    queries.push(getQueryForType('official_jobs'));
    queries.push(getQueryForType('people_hiring_posts'));
    queries.push(getQueryForType('company_hiring_posts'));
  } else {
    queries.push(getQueryForType(params.source_type));
  }

  return queries.filter(Boolean);
}

