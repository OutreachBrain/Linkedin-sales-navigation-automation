import type { LatestExperience } from '../types';
export {
  expandAboutSection,
  extractAboutFromLeadPanel,
  findAboutSection,
  findAboutShowMoreButton,
  getAboutText,
  waitForAboutExpansion,
  cleanAboutTextFromContainer,
} from './about-section-extract';
import {
  expandAboutSection,
  extractAboutFromLeadPanel,
} from './about-section-extract';
import {
  extractLatestExperienceFromLeadPanel as extractLatestExperienceAsync,
  findExperienceSection,
  getTopLevelExperienceEntries,
  clickShowMoreInExperienceEntry,
} from './latest-experience-extract';

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export async function expandLatestExperienceDescription(panel: Element): Promise<void> {
  const section = findExperienceSection(panel);
  if (!section) return;
  const first = getTopLevelExperienceEntries(section)[0];
  if (!first) return;
  clickShowMoreInExperienceEntry(first, 3);
  await sleep(120);
}

/** @deprecated use async extractLatestExperienceFromLeadPanel */
export function extractLatestExperienceFromLeadPanelSync(
  panel: Element,
): LatestExperience | null {
  void panel;
  return null;
}

export { extractLatestExperienceFromLeadPanel } from './latest-experience-extract';

export async function extractProfileEnrichmentFromLeadPanel(
  panel: Element,
): Promise<{ about: string | null; latestExperience: LatestExperience | null }> {
  await expandAboutSection(panel);
  const about = extractAboutFromLeadPanel(panel);
  await expandLatestExperienceDescription(panel);
  const latestExperience = await extractLatestExperienceAsync(panel);
  return { about, latestExperience };
}
