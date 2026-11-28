import test from 'node:test'
import assert from 'node:assert/strict'
import { CAMPAIGN_UPDATE_MAX_LENGTH, CAMPAIGN_UPDATE_PAGE_SIZE, campaignUpdateCharacterCount, isValidCampaignUpdate, truncateCampaignUpdate } from '../src/lib/campaignUpdates.ts'

test('campaign updates enforce 500 Unicode code points and 20-item pages', () => {
  assert.equal(CAMPAIGN_UPDATE_MAX_LENGTH, 500)
  assert.equal(CAMPAIGN_UPDATE_PAGE_SIZE, 20)
  assert.equal(campaignUpdateCharacterCount('A😀B'), 3)
  assert.equal(truncateCampaignUpdate('😀'.repeat(501)), '😀'.repeat(500))
  assert.equal(isValidCampaignUpdate('  '), false)
  assert.equal(isValidCampaignUpdate('a'.repeat(500)), true)
  assert.equal(isValidCampaignUpdate('a'.repeat(501)), false)
})
