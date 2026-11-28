export const CAMPAIGN_UPDATE_MAX_LENGTH = 500
export const CAMPAIGN_UPDATE_PAGE_SIZE = 20

export function campaignUpdateCharacterCount(value: string): number {
  return Array.from(value).length
}

export function truncateCampaignUpdate(value: string): string {
  return Array.from(value).slice(0, CAMPAIGN_UPDATE_MAX_LENGTH).join('')
}

export function isValidCampaignUpdate(value: string): boolean {
  const trimmed = value.trim()
  return trimmed.length > 0 && campaignUpdateCharacterCount(trimmed) <= CAMPAIGN_UPDATE_MAX_LENGTH
}
