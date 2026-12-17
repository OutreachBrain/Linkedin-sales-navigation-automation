import type { ProspectSnippet } from './schemas.js';

/** Search-card-only fields (first pass before profile inspect). */
export const JULIA_SEARCH_CARD_ONLY: ProspectSnippet = {
  name: 'Julia Chimisova',
  title: 'Founder',
  company: 'Lavendo',
  location: 'San Francisco, California, United States',
  profileUrl: 'https://www.linkedin.com/sales/lead/julia-chimisova',
};

/** Search-card + full-profile fields for Julia Chimisova regression. */
export const JULIA_CHIMISOVA_PROSPECT: ProspectSnippet = {
  name: 'Julia Chimisova',
  title: 'Founder',
  company: 'Lavendo',
  location: 'San Francisco, California, United States',
  profileUrl: 'https://www.linkedin.com/sales/lead/julia-chimisova',
  headline:
    'Founder @ Lavendo | Executive, GTM & Technical Search for VC-Backed Startups | Sales, Partnerships, Solutions Architecture, Forward Deployed Engineering | San Francisco',
  experienceEntries: [
    {
      title: 'Founder',
      company: 'Lavendo',
      startDate: 'Jul 2021',
      endDate: null,
      isCurrent: true,
      location: 'San Francisco, California, United States',
      description: null,
    },
  ],
};
