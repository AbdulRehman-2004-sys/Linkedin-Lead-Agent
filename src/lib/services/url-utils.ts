export function cleanLinkedInUrl(url: string, type: 'people' | 'jobs' = 'people'): string | null {
  if (!url) return null;
  try {
    // If the URL doesn't start with a protocol, default to https
    const formattedUrl = url.match(/^https?:\/\//i) ? url : `https://${url}`;
    const parsed = new URL(formattedUrl);
    
    // Check if hostname is LinkedIn
    const hostname = parsed.hostname.toLowerCase();
    if (!hostname.includes('linkedin.com')) {
      return null;
    }

    let pathname = parsed.pathname;

    if (type === 'jobs') {
      // For jobs/posts/company: check if pathname contains /jobs/, /posts/, /company/, or /in/
      const allowedPaths = ['/jobs/', '/posts/', '/company/', '/in/'];
      const isAllowed = allowedPaths.some(p => pathname.toLowerCase().includes(p));
      if (!isAllowed) {
        return null;
      }
    } else {
      // Check if pathname represents a profile URL (/in/...)
      if (!pathname.startsWith('/in/')) {
        const match = pathname.match(/\/in\/[^/]+/i);
        if (match) {
          pathname = match[0];
        } else {
          return null;
        }
      }
    }

    // Clean tracking parameters and trailing slashes
    let cleanPath = pathname.split('?')[0].split('#')[0];
    // Remove trailing slash if present
    if (cleanPath.endsWith('/') && cleanPath.length > 4) {
      cleanPath = cleanPath.slice(0, -1);
    }

    return `https://www.linkedin.com${cleanPath}`;
  } catch {
    return null;
  }
}

