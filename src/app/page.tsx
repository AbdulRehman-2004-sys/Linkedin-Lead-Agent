'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { 
  Search, 
  Download, 
  Sparkles, 
  MapPin, 
  Briefcase, 
  Tag, 
  User, 
  Copy, 
  Check, 
  ExternalLink,
  MessageSquare,
  AlertCircle,
  Clock,
  History,
  Info,
  Calendar,
  Layers
} from 'lucide-react';

interface Campaign {
  id: string;
  icpJson: string;
  createdAt: string;
  _count?: {
    leads: number;
    jobs: number;
  };
}

interface Lead {
  id: string;
  name: string | null;
  title: string | null;
  company: string | null;
  linkedinUrl: string;
  score: number;
  message: string | null;
}

interface Job {
  id: string;
  title: string | null;
  companyName: string | null;
  location: string | null;
  sourceType: string;
  postedWithin: string;
  employmentType: string;
  workplaceType: string;
  applicationType: string;
  linkedinUrl: string;
}

export default function LeadDiscoveryDashboard() {
  // Mode selection state
  const [discoveryType, setDiscoveryType] = useState<'people' | 'jobs'>('people');

  // People ICP form inputs
  const [role, setRole] = useState('');
  const [industry, setIndustry] = useState('');
  const [location, setLocation] = useState('');
  const [keywords, setKeywords] = useState('');
  const [leadCount, setLeadCount] = useState(50);
  const [minimumScore, setMinimumScore] = useState(70);

  // Job Discovery form inputs
  const [jobTitle, setJobTitle] = useState('');
  const [jobLocation, setJobLocation] = useState('');
  const [postedWithin, setPostedWithin] = useState('any');
  const [sourceType, setSourceType] = useState('all');
  const [employmentType, setEmploymentType] = useState('full_time');
  const [workplaceType, setWorkplaceType] = useState('remote');
  const [applicationType, setApplicationType] = useState('all');

  // App state
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [loadingLeads, setLoadingLeads] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [copiedLeadId, setCopiedLeadId] = useState<string | null>(null);
  const [activeMessage, setActiveMessage] = useState<Lead | null>(null);

  const getCampaignType = (campaign: Campaign) => {
    try {
      const parsed = JSON.parse(campaign.icpJson);
      return parsed.type || 'people';
    } catch {
      return 'people';
    }
  };

  const fetchCampaigns = useCallback(async () => {
    try {
      const res = await fetch('/api/campaigns');
      if (!res.ok) throw new Error('Failed to fetch campaigns');
      const data = await res.json();
      setCampaigns(data);
      setSelectedCampaignId((prev) => {
        if (data.length > 0 && !prev) {
          return data[0].id;
        }
        return prev;
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error loading campaigns');
    }
  }, []);

  const fetchCampaignDetails = useCallback(async (campaignId: string, type: string) => {
    setLoadingLeads(true);
    try {
      if (type === 'jobs') {
        const res = await fetch(`/api/jobs?campaignId=${campaignId}`);
        if (!res.ok) throw new Error('Failed to fetch jobs');
        const data = await res.json();
        setJobs(data);
        setLeads([]);
      } else {
        const res = await fetch(`/api/leads?campaignId=${campaignId}`);
        if (!res.ok) throw new Error('Failed to fetch leads');
        const data = await res.json();
        setLeads(data);
        setJobs([]);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error loading campaign details');
    } finally {
      setLoadingLeads(false);
    }
  }, []);

  // Load campaigns on mount
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchCampaigns();
  }, [fetchCampaigns]);

  // Fetch details when selected campaign changes
  useEffect(() => {
    if (selectedCampaignId) {
      const selected = campaigns.find(c => c.id === selectedCampaignId);
      const type = selected ? getCampaignType(selected) : 'people';
      // eslint-disable-next-line react-hooks/set-state-in-effect
      fetchCampaignDetails(selectedCampaignId, type);
    }
  }, [selectedCampaignId, campaigns, fetchCampaignDetails]);

  const handleStartDiscovery = async (e: React.FormEvent) => {
    e.preventDefault();

    if (discoveryType === 'people' && !role && !industry && !keywords) {
      setError('Please provide at least a Role, Industry, or Keywords to narrow down the search.');
      return;
    }
    if (discoveryType === 'jobs' && !jobTitle) {
      setError('Please provide a Job Title.');
      return;
    }

    setIsSearching(true);
    setError(null);
    setSuccess(null);

    try {
      const payload = discoveryType === 'people' ? {
        type: 'people',
        role, 
        industry, 
        location, 
        keywords, 
        lead_count: leadCount, 
        minimum_score: minimumScore 
      } : {
        type: 'jobs',
        job_title: jobTitle,
        location: jobLocation,
        lead_count: leadCount,
        posted_within: postedWithin,
        source_type: sourceType,
        employment_type: employmentType,
        workplace_type: workplaceType,
        application_type: applicationType,
      };

      const res = await fetch('/api/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Discovery campaign failed.');
      }

      if (discoveryType === 'people') {
        if (data.found < data.requested) {
          setSuccess(`Discovered and analyzed ${data.leads?.length || 0} leads successfully! (Requested ${data.requested}, but only ${data.found} matching leads are currently available.)`);
        } else {
          setSuccess(`Discovered and analyzed ${data.leads?.length || 0} leads successfully!`);
        }
        setLeads(data.leads || []);
        setJobs([]);
      } else {
        if (data.found < data.requested) {
          setSuccess(`Discovered ${data.jobs?.length || 0} job opportunities successfully! (Requested ${data.requested}, but only ${data.found} matching jobs are currently available.)`);
        } else {
          setSuccess(`Discovered ${data.jobs?.length || 0} job opportunities successfully!`);
        }
        setJobs(data.jobs || []);
        setLeads([]);
      }
      
      // Refresh campaign list
      await fetchCampaigns();
      
      // Select the newly created campaign
      setSelectedCampaignId(data.campaign.id);

      // Clear input fields
      if (discoveryType === 'people') {
        setRole('');
        setIndustry('');
        setLocation('');
        setKeywords('');
        setLeadCount(50);
        setMinimumScore(70);
      } else {
        setJobTitle('');
        setJobLocation('');
        setPostedWithin('any');
        setSourceType('all');
        setEmploymentType('full_time');
        setWorkplaceType('remote');
        setApplicationType('all');
        setLeadCount(50);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An error occurred during discovery.');
    } finally {
      setIsSearching(false);
    }
  };

  const copyToClipboard = (text: string, leadId: string) => {
    navigator.clipboard.writeText(text);
    setCopiedLeadId(leadId);
    setTimeout(() => setCopiedLeadId(null), 2000);
  };

  const getScoreColorClass = (score: number) => {
    if (score >= 80) return 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';
    if (score >= 50) return 'bg-amber-500/10 text-amber-400 border border-amber-500/20';
    return 'bg-rose-500/10 text-rose-400 border border-rose-500/20';
  };

  const getIcpDetails = (campaign: Campaign) => {
    try {
      const parsed = JSON.parse(campaign.icpJson);
      const parts = [];
      if (parsed.type === 'jobs') {
        parts.push(`Job: ${parsed.job_title}`);
        if (parsed.location) parts.push(`Loc: ${parsed.location}`);
        if (parsed.source_type) parts.push(`Source: ${parsed.source_type}`);
      } else {
        if (parsed.role) parts.push(`Role: ${parsed.role}`);
        if (parsed.industry) parts.push(`Industry: ${parsed.industry}`);
        if (parsed.location) parts.push(`Loc: ${parsed.location}`);
        if (parsed.keywords) parts.push(`Kw: ${parsed.keywords}`);
      }
      if (parsed.lead_count) parts.push(`Count: ${parsed.lead_count}`);
      return parts.join(' | ') || 'Generic Campaign';
    } catch {
      return 'Campaign Details';
    }
  };

  const getSelectedCampaignDetails = () => {
    const selected = campaigns.find(c => c.id === selectedCampaignId);
    if (!selected) return null;
    try {
      return JSON.parse(selected.icpJson);
    } catch {
      return null;
    }
  };

  const icpInfo = getSelectedCampaignDetails();
  const selectedCampaignType = selectedCampaignId 
    ? (campaigns.find(c => c.id === selectedCampaignId) ? getCampaignType(campaigns.find(c => c.id === selectedCampaignId)!) : 'people')
    : 'people';

  const getCampaignCount = (c: Campaign) => {
    const isJob = getCampaignType(c) === 'jobs';
    return isJob ? (c._count?.jobs || 0) : (c._count?.leads || 0);
  };

  const getCampaignLabel = (c: Campaign) => {
    const isJob = getCampaignType(c) === 'jobs';
    return isJob ? 'jobs' : 'leads';
  };

  return (
    <div className="min-h-screen bg-[#090b11] text-slate-100 selection:bg-indigo-500 selection:text-white">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 w-full border-b border-slate-800 bg-[#090b11]/85 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="relative">
              <div className="absolute -inset-0.5 rounded-lg bg-gradient-to-r from-indigo-500 to-purple-600 opacity-70 blur-xs"></div>
              <div className="relative flex h-10 w-10 items-center justify-center rounded-lg bg-[#111625] text-indigo-400 border border-indigo-500/20">
                <Sparkles className="h-5 w-5 animate-pulse" />
              </div>
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-indigo-200 via-indigo-100 to-purple-200 bg-clip-text text-transparent">
                LinkedIn Discovery Engine
              </h1>
              <p className="text-xs text-slate-500 font-medium">Google X-Ray Lead & Job Finder</p>
            </div>
          </div>
          <div className="flex items-center space-x-2 text-xs text-slate-400 border border-slate-800 bg-[#111625] px-3 py-1.5 rounded-full">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping"></span>
            <span>Local Database Active</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8">
        {/* Error/Success banners */}
        {error && (
          <div className="mb-6 flex items-start space-x-3 rounded-xl border border-rose-500/20 bg-rose-500/5 p-4 text-sm text-rose-300">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <p className="font-semibold text-rose-200">Processing Error</p>
              <p className="mt-1">{error}</p>
            </div>
          </div>
        )}

        {success && (
          <div className="mb-6 flex items-start space-x-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm text-emerald-300">
            <Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <p className="font-semibold text-emerald-200">Operation Successful</p>
              <p className="mt-1">{success}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* LEFT COLUMN: Discovery Form & Past Campaigns */}
          <div className="space-y-8 lg:col-span-4">
            
            {/* Discovery Form */}
            <div className="rounded-2xl border border-slate-800 bg-[#0f1422] p-6 shadow-xl relative overflow-hidden">
              <div className="absolute top-0 right-0 h-[200px] w-[200px] bg-indigo-500/5 rounded-full blur-3xl pointer-events-none"></div>
              
              {/* Tab Selector */}
              <div className="flex border-b border-slate-800 mb-6">
                <button
                  type="button"
                  onClick={() => setDiscoveryType('people')}
                  className={`flex-1 pb-3 text-center text-xs font-bold uppercase tracking-wider transition border-b-2 ${
                    discoveryType === 'people'
                      ? 'border-indigo-500 text-indigo-400'
                      : 'border-transparent text-slate-500 hover:text-slate-300'
                  }`}
                >
                  Find People
                </button>
                <button
                  type="button"
                  onClick={() => setDiscoveryType('jobs')}
                  className={`flex-1 pb-3 text-center text-xs font-bold uppercase tracking-wider transition border-b-2 ${
                    discoveryType === 'jobs'
                      ? 'border-indigo-500 text-indigo-400'
                      : 'border-transparent text-slate-500 hover:text-slate-300'
                  }`}
                >
                  Find Jobs
                </button>
              </div>

              <h2 className="text-lg font-semibold text-slate-200 flex items-center space-x-2">
                <Search className="h-5 w-5 text-indigo-400" />
                <span>{discoveryType === 'people' ? 'ICP Target Discovery' : 'Job Target Discovery'}</span>
              </h2>
              <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                Generate Google X-Ray queries to extract matching {discoveryType === 'people' ? 'profiles' : 'job postings'}.
              </p>

              <form onSubmit={handleStartDiscovery} className="mt-6 space-y-4">
                {discoveryType === 'people' ? (
                  /* PEOPLE DISCOVERY FIELDS */
                  <>
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">Target Role</label>
                      <div className="relative mt-1.5">
                        <Briefcase className="absolute top-3 left-3 h-4 w-4 text-slate-500" />
                        <input
                          type="text"
                          placeholder="e.g. Founder, CEO, Head of Sales"
                          value={role}
                          onChange={(e) => setRole(e.target.value)}
                          className="w-full rounded-lg border border-slate-800 bg-[#151b2e] py-2.5 pl-10 pr-4 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none transition"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">Industry</label>
                      <div className="relative mt-1.5">
                        <Tag className="absolute top-3 left-3 h-4 w-4 text-slate-500" />
                        <input
                          type="text"
                          placeholder="e.g. AI, SaaS, Fintech"
                          value={industry}
                          onChange={(e) => setIndustry(e.target.value)}
                          className="w-full rounded-lg border border-slate-800 bg-[#151b2e] py-2.5 pl-10 pr-4 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none transition"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">Location</label>
                      <div className="relative mt-1.5">
                        <MapPin className="absolute top-3 left-3 h-4 w-4 text-slate-500" />
                        <input
                          type="text"
                          placeholder="e.g. San Francisco, USA, London"
                          value={location}
                          onChange={(e) => setLocation(e.target.value)}
                          className="w-full rounded-lg border border-slate-800 bg-[#151b2e] py-2.5 pl-10 pr-4 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none transition"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">Keywords (Comma separated)</label>
                      <div className="relative mt-1.5">
                        <Sparkles className="absolute top-3 left-3 h-4 w-4 text-slate-500" />
                        <input
                          type="text"
                          placeholder="e.g. LLM, machine learning, B2B"
                          value={keywords}
                          onChange={(e) => setKeywords(e.target.value)}
                          className="w-full rounded-lg border border-slate-800 bg-[#151b2e] py-2.5 pl-10 pr-4 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none transition"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">Lead Count</label>
                        <div className="relative mt-1.5">
                          <User className="absolute top-3 left-3 h-4 w-4 text-slate-500" />
                          <input
                            type="number"
                            min="1"
                            max="100"
                            placeholder="e.g. 50"
                            value={leadCount}
                            onChange={(e) => setLeadCount(Number(e.target.value))}
                            className="w-full rounded-lg border border-slate-800 bg-[#151b2e] py-2.5 pl-10 pr-4 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none transition"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">Min Score (%)</label>
                        <div className="relative mt-1.5">
                          <Sparkles className="absolute top-3 left-3 h-4 w-4 text-slate-500" />
                          <input
                            type="number"
                            min="0"
                            max="100"
                            placeholder="e.g. 70"
                            value={minimumScore}
                            onChange={(e) => setMinimumScore(Number(e.target.value))}
                            className="w-full rounded-lg border border-slate-800 bg-[#151b2e] py-2.5 pl-10 pr-4 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none transition"
                          />
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  /* JOB DISCOVERY FIELDS */
                  <>
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 font-mono">Job Title</label>
                      <div className="relative mt-1.5">
                        <Briefcase className="absolute top-3 left-3 h-4 w-4 text-slate-500" />
                        <input
                          type="text"
                          name="job_title"
                          placeholder="e.g. Frontend Developer"
                          value={jobTitle}
                          onChange={(e) => setJobTitle(e.target.value)}
                          className="w-full rounded-lg border border-slate-800 bg-[#151b2e] py-2.5 pl-10 pr-4 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none transition"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 font-mono">Location</label>
                      <div className="relative mt-1.5">
                        <MapPin className="absolute top-3 left-3 h-4 w-4 text-slate-500" />
                        <input
                          type="text"
                          name="location"
                          placeholder="e.g. Lahore, Pakistan"
                          value={jobLocation}
                          onChange={(e) => setJobLocation(e.target.value)}
                          className="w-full rounded-lg border border-slate-800 bg-[#151b2e] py-2.5 pl-10 pr-4 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none transition"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 font-mono">Lead Count</label>
                        <div className="relative mt-1.5">
                          <User className="absolute top-3 left-3 h-4 w-4 text-slate-500" />
                          <input
                            type="number"
                            name="lead_count"
                            min="1"
                            placeholder="50"
                            value={leadCount}
                            onChange={(e) => setLeadCount(Number(e.target.value))}
                            className="w-full rounded-lg border border-slate-800 bg-[#151b2e] py-2.5 pl-10 pr-4 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none transition"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 font-mono">Posted Within</label>
                        <div className="relative mt-1.5">
                          <select
                            name="posted_within"
                            value={postedWithin}
                            onChange={(e) => setPostedWithin(e.target.value)}
                            className="w-full rounded-lg border border-slate-800 bg-[#151b2e] py-2.5 px-3 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none transition appearance-none"
                          >
                            <option value="24h">Last 24 Hours</option>
                            <option value="3d">Last 3 Days</option>
                            <option value="7d">Last 7 Days</option>
                            <option value="30d">Last 30 Days</option>
                            <option value="any">Any Time</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 font-mono">Source Type</label>
                      <div className="relative mt-1.5">
                        <select
                          name="source_type"
                          value={sourceType}
                          onChange={(e) => setSourceType(e.target.value)}
                          className="w-full rounded-lg border border-slate-800 bg-[#151b2e] py-2.5 px-3 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none transition"
                        >
                          <option value="official_jobs">Official LinkedIn Jobs</option>
                          <option value="people_hiring_posts">People Hiring Posts</option>
                          <option value="company_hiring_posts">Company Hiring Posts</option>
                          <option value="all">All Sources</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 font-mono">Employment</label>
                        <select
                          name="employment_type"
                          value={employmentType}
                          onChange={(e) => setEmploymentType(e.target.value)}
                          className="w-full mt-1 rounded-lg border border-slate-800 bg-[#151b2e] py-2 px-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none transition"
                        >
                          <option value="full_time">Full-time</option>
                          <option value="part_time">Part-time</option>
                          <option value="contract">Contract</option>
                          <option value="internship">Internship</option>
                          <option value="temporary">Temporary</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 font-mono">Workplace</label>
                        <select
                          name="workplace_type"
                          value={workplaceType}
                          onChange={(e) => setWorkplaceType(e.target.value)}
                          className="w-full mt-1 rounded-lg border border-slate-800 bg-[#151b2e] py-2 px-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none transition"
                        >
                          <option value="remote">Remote</option>
                          <option value="hybrid">Hybrid</option>
                          <option value="on_site">On-site</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 font-mono">Apply Type</label>
                        <select
                          name="application_type"
                          value={applicationType}
                          onChange={(e) => setApplicationType(e.target.value)}
                          className="w-full mt-1 rounded-lg border border-slate-800 bg-[#151b2e] py-2 px-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none transition"
                        >
                          <option value="all">All</option>
                          <option value="easy_apply">Easy Apply</option>
                          <option value="external_apply">External Apply</option>
                        </select>
                      </div>
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={isSearching}
                  className="relative w-full mt-4 flex items-center justify-center space-x-2 py-3 px-4 rounded-lg bg-indigo-600 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-500 transition disabled:opacity-50"
                >
                  {isSearching ? (
                    <>
                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"></div>
                      <span>Searching Google SERP & Processing...</span>
                    </>
                  ) : (
                    <>
                      <Search className="h-4 w-4" />
                      <span>{discoveryType === 'people' ? 'Start Lead Discovery' : 'Start Job Discovery'}</span>
                    </>
                  )}
                </button>
              </form>
            </div>

            {/* Campaign History */}
            <div className="rounded-2xl border border-slate-800 bg-[#0f1422] p-6 shadow-xl">
              <h2 className="text-sm font-semibold text-slate-200 uppercase tracking-wider flex items-center space-x-2">
                <History className="h-4 w-4 text-indigo-400" />
                <span>Discovery History</span>
              </h2>

              <div className="mt-4 space-y-2 max-h-[300px] overflow-y-auto custom-scrollbar">
                {campaigns.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">No past discoveries found.</p>
                ) : (
                  campaigns.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => setSelectedCampaignId(c.id)}
                      className={`w-full text-left p-3 rounded-lg border text-xs transition flex flex-col justify-between items-stretch ${
                        selectedCampaignId === c.id
                          ? 'bg-indigo-500/10 border-indigo-500/30 text-indigo-200'
                          : 'bg-[#151b2e]/60 border-slate-800 hover:bg-[#151b2e] text-slate-400'
                      }`}
                    >
                      <span className="font-semibold text-slate-200 truncate block">
                        {getIcpDetails(c)}
                      </span>
                      <span className="mt-2 text-[10px] text-slate-500 flex justify-between items-center">
                        <span className="flex items-center">
                          <Clock className="h-3 w-3 mr-1" />
                          {new Date(c.createdAt).toLocaleDateString()}
                        </span>
                        <span className="bg-[#1b233a] border border-slate-800 px-1.5 py-0.5 rounded-md text-slate-400">
                          {getCampaignCount(c)} {getCampaignLabel(c)}
                        </span>
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>

          </div>

          {/* RIGHT COLUMN: Results Dashboard */}
          <div className="lg:col-span-8">
            <div className="rounded-2xl border border-slate-800 bg-[#0f1422] p-6 shadow-xl min-h-[500px] flex flex-col justify-between">
              
              {/* Header section with selected campaign details & export button */}
              <div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-200 flex items-center space-x-2">
                      {selectedCampaignType === 'jobs' ? (
                        <Briefcase className="h-5 w-5 text-indigo-400" />
                      ) : (
                        <User className="h-5 w-5 text-indigo-400" />
                      )}
                      <span>{selectedCampaignType === 'jobs' ? 'Discovered Jobs Dashboard' : 'Discovered Leads Dashboard'}</span>
                    </h2>
                    {icpInfo && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {icpInfo.type === 'jobs' ? (
                          <>
                            {icpInfo.job_title && (
                              <span className="bg-[#161d33] border border-slate-800 text-indigo-300 text-[10px] px-2 py-0.5 rounded-md">
                                Job: {icpInfo.job_title}
                              </span>
                            )}
                            {icpInfo.location && (
                              <span className="bg-[#161d33] border border-slate-800 text-indigo-300 text-[10px] px-2 py-0.5 rounded-md">
                                Loc: {icpInfo.location}
                              </span>
                            )}
                            {icpInfo.source_type && (
                              <span className="bg-[#161d33] border border-slate-800 text-indigo-300 text-[10px] px-2 py-0.5 rounded-md capitalize font-mono">
                                Source: {icpInfo.source_type.replace('_', ' ')}
                              </span>
                            )}
                            {icpInfo.employment_type && (
                              <span className="bg-[#161d33] border border-slate-800 text-indigo-300 text-[10px] px-2 py-0.5 rounded-md capitalize font-mono">
                                Type: {icpInfo.employment_type.replace('_', ' ')}
                              </span>
                            )}
                            {icpInfo.workplace_type && (
                              <span className="bg-[#161d33] border border-slate-800 text-indigo-300 text-[10px] px-2 py-0.5 rounded-md capitalize font-mono">
                                Workplace: {icpInfo.workplace_type.replace('_', ' ')}
                              </span>
                            )}
                            {icpInfo.lead_count && (
                              <span className="bg-[#161d33] border border-slate-800 text-indigo-300 text-[10px] px-2 py-0.5 rounded-md font-mono">
                                Target: {icpInfo.lead_count}
                              </span>
                            )}
                          </>
                        ) : (
                          <>
                            {icpInfo.role && (
                              <span className="bg-[#161d33] border border-slate-800 text-indigo-300 text-[10px] px-2 py-0.5 rounded-md">
                                Role: {icpInfo.role}
                              </span>
                            )}
                            {icpInfo.industry && (
                              <span className="bg-[#161d33] border border-slate-800 text-indigo-300 text-[10px] px-2 py-0.5 rounded-md">
                                Industry: {icpInfo.industry}
                              </span>
                            )}
                            {icpInfo.location && (
                              <span className="bg-[#161d33] border border-slate-800 text-indigo-300 text-[10px] px-2 py-0.5 rounded-md">
                                Loc: {icpInfo.location}
                              </span>
                            )}
                            {icpInfo.keywords && (
                              <span className="bg-[#161d33] border border-slate-800 text-indigo-300 text-[10px] px-2 py-0.5 rounded-md">
                                Keywords: {icpInfo.keywords}
                              </span>
                            )}
                            {icpInfo.lead_count && (
                              <span className="bg-[#161d33] border border-slate-800 text-indigo-300 text-[10px] px-2 py-0.5 rounded-md">
                                Target Leads: {icpInfo.lead_count}
                              </span>
                            )}
                            {icpInfo.minimum_score && (
                              <span className="bg-[#161d33] border border-slate-800 text-indigo-300 text-[10px] px-2 py-0.5 rounded-md">
                                Min Score: {icpInfo.minimum_score}%
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {selectedCampaignId && (
                    selectedCampaignType === 'jobs' ? (
                      jobs.length > 0 && (
                        <a
                          href={`/api/jobs/export?campaignId=${selectedCampaignId}`}
                          className="inline-flex items-center justify-center space-x-2 rounded-lg bg-[#151b2e] border border-slate-800 px-4 py-2 text-sm font-semibold text-slate-300 hover:text-white hover:bg-slate-800 transition"
                        >
                          <Download className="h-4 w-4" />
                          <span>Export CSV</span>
                        </a>
                      )
                    ) : (
                      leads.length > 0 && (
                        <a
                          href={`/api/leads/export?campaignId=${selectedCampaignId}`}
                          className="inline-flex items-center justify-center space-x-2 rounded-lg bg-[#151b2e] border border-slate-800 px-4 py-2 text-sm font-semibold text-slate-300 hover:text-white hover:bg-slate-800 transition"
                        >
                          <Download className="h-4 w-4" />
                          <span>Export CSV</span>
                        </a>
                      )
                    )
                  )}
                </div>

                {/* Table Views */}
                <div className="mt-6 overflow-x-auto">
                  {loadingLeads ? (
                    <div className="flex flex-col items-center justify-center py-20">
                      <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent"></div>
                      <p className="mt-4 text-sm text-slate-400 font-medium">Loading campaign details...</p>
                    </div>
                  ) : selectedCampaignType === 'jobs' ? (
                    jobs.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-20 text-center border border-dashed border-slate-800 rounded-xl bg-[#090b11]/30">
                        <Info className="h-8 w-8 text-slate-600" />
                        <p className="mt-3 text-sm text-slate-400 font-medium">No jobs found in this campaign.</p>
                        <p className="mt-1 text-xs text-slate-500 max-w-sm">
                          Start discovery on the left panel or check if search query returned matching job listings.
                        </p>
                      </div>
                    ) : (
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-800 text-xs text-slate-400 uppercase tracking-wider font-mono">
                            <th className="py-3 px-4 font-semibold">Job Title</th>
                            <th className="py-3 px-4 font-semibold">Company / Location</th>
                            <th className="py-3 px-4 font-semibold">Source / Type</th>
                            <th className="py-3 px-4 font-semibold text-center">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800 text-sm">
                          {jobs.map((job) => (
                            <tr key={job.id} className="hover:bg-[#151b2e]/30 transition">
                              <td className="py-4 px-4 font-medium text-slate-200">
                                {job.title || 'Unknown Role'}
                              </td>
                              <td className="py-4 px-4">
                                <div className="text-slate-300 font-medium truncate max-w-[200px]">
                                  {job.companyName || 'N/A'}
                                </div>
                                <div className="text-slate-500 text-xs mt-0.5 truncate max-w-[200px] flex items-center">
                                  <MapPin className="h-3 w-3 mr-1 text-slate-600" />
                                  {job.location || 'N/A'}
                                </div>
                              </td>
                              <td className="py-4 px-4">
                                <div className="flex flex-wrap gap-1">
                                  <span className="bg-[#1b233a] border border-slate-800 text-slate-300 text-[10px] px-1.5 py-0.5 rounded font-mono">
                                    {job.sourceType === 'official_jobs' ? 'Official Job' : job.sourceType === 'people_hiring_posts' ? 'People Post' : 'Company Post'}
                                  </span>
                                  <span className="bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-[10px] px-1.5 py-0.5 rounded capitalize font-mono">
                                    {job.workplaceType}
                                  </span>
                                  <span className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] px-1.5 py-0.5 rounded capitalize font-mono">
                                    {job.employmentType?.replace('_', ' ')}
                                  </span>
                                </div>
                              </td>
                              <td className="py-4 px-4 text-center">
                                <a
                                  href={job.linkedinUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex p-1.5 rounded bg-[#151b2e] border border-slate-800 text-slate-400 hover:text-indigo-400 hover:border-indigo-500/30 transition"
                                  title="View Public Post Link"
                                >
                                  <ExternalLink className="h-4 w-4" />
                                </a>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )
                  ) : (
                    leads.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-20 text-center border border-dashed border-slate-800 rounded-xl bg-[#090b11]/30">
                        <Info className="h-8 w-8 text-slate-600" />
                        <p className="mt-3 text-sm text-slate-400 font-medium">No leads found in this campaign.</p>
                        <p className="mt-1 text-xs text-slate-500 max-w-sm">
                          Start discovery on the left panel or check if search query returned matching profiles.
                        </p>
                      </div>
                    ) : (
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-800 text-xs text-slate-400 uppercase tracking-wider">
                            <th className="py-3 px-4 font-semibold">Name</th>
                            <th className="py-3 px-4 font-semibold">Title / Company</th>
                            <th className="py-3 px-4 font-semibold text-center">Score</th>
                            <th className="py-3 px-4 font-semibold text-center">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800 text-sm">
                          {leads.map((lead) => (
                            <tr key={lead.id} className="hover:bg-[#151b2e]/30 transition">
                              <td className="py-4 px-4 font-medium text-slate-200">
                                {lead.name || 'Unknown Lead'}
                              </td>
                              <td className="py-4 px-4">
                                <div className="text-slate-300 font-medium truncate max-w-[200px]">
                                  {lead.title || 'N/A'}
                                </div>
                                <div className="text-slate-500 text-xs mt-0.5 truncate max-w-[200px]">
                                  at {lead.company || 'N/A'}
                                </div>
                              </td>
                              <td className="py-4 px-4 text-center">
                                <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${getScoreColorClass(lead.score)}`}>
                                  {lead.score}%
                                </span>
                              </td>
                              <td className="py-4 px-4">
                                <div className="flex items-center justify-center space-x-2">
                                  <a
                                    href={lead.linkedinUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1.5 rounded bg-[#151b2e] border border-slate-800 text-slate-400 hover:text-indigo-400 hover:border-indigo-500/30 transition"
                                    title="View Public Profile Link"
                                  >
                                    <ExternalLink className="h-4 w-4" />
                                  </a>
                                  {lead.message && (
                                    <button
                                      onClick={() => setActiveMessage(lead)}
                                      className="p-1.5 rounded bg-[#151b2e] border border-slate-800 text-slate-400 hover:text-indigo-400 hover:border-indigo-500/30 transition"
                                      title="View Personalized Message"
                                    >
                                      <MessageSquare className="h-4 w-4" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )
                  )}
                </div>
              </div>

              {/* Total Leads Count */}
              {selectedCampaignType === 'jobs' ? (
                jobs.length > 0 && (
                  <div className="border-t border-slate-800 pt-4 mt-6 flex justify-between items-center text-xs text-slate-500 font-mono">
                    <span>Showing {jobs.length} discovered job opportunities</span>
                    <span>Scored & Inferred using OpenAI GPT-4o-mini</span>
                  </div>
                )
              ) : (
                leads.length > 0 && (
                  <div className="border-t border-slate-800 pt-4 mt-6 flex justify-between items-center text-xs text-slate-500">
                    <span>Showing {leads.length} discovered candidates</span>
                    <span>Scored using OpenAI GPT-4o-mini</span>
                  </div>
                )
              )}

            </div>
          </div>
        </div>
      </main>

      {/* MODAL: View Outreach Message */}
      {activeMessage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in">
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#0f1422] p-6 shadow-2xl relative">
            <h3 className="text-base font-bold text-slate-200 flex items-center space-x-2">
              <MessageSquare className="h-5 w-5 text-indigo-400" />
              <span>Outreach Message for {activeMessage.name || 'Lead'}</span>
            </h3>
            
            <div className="mt-4 p-4 rounded-xl border border-slate-800 bg-[#090b11] text-sm text-slate-300 leading-relaxed whitespace-pre-wrap select-all font-mono">
              {activeMessage.message}
            </div>

            <div className="mt-6 flex justify-between items-center">
              <span className="text-[10px] text-slate-500">
                Score: {activeMessage.score}% | Role: {activeMessage.title}
              </span>
              <div className="flex space-x-2">
                <button
                  onClick={() => setActiveMessage(null)}
                  className="px-4 py-2 rounded-lg border border-slate-800 text-xs font-semibold text-slate-400 hover:bg-slate-800 transition"
                >
                  Close
                </button>
                <button
                  onClick={() => copyToClipboard(activeMessage.message || '', activeMessage.id)}
                  className="px-4 py-2 rounded-lg bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-500 transition flex items-center space-x-1.5"
                >
                  {copiedLeadId === activeMessage.id ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Message</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

