const U = require('./util');

// Event caps: every event of a campaign can have a cap (events[i].cap, 0 = no cap).
// The cap counts LEADS THAT REACHED that event. When any capped event reaches its cap, the campaign is paused automatically.

// How many leads reached event number `no` of this campaign.
async function eventCount(sb, campaignId, no) {
  const { count, error } = await sb.from('conversions').select('*', { count: 'exact', head: true })
    .eq('campaign_id', campaignId).contains('events', [{ no }]);
  if (error) throw error;
  return count || 0;
}

// First capped event that is full, or null. `only` = check just that event number (used right after a postback).
async function capHit(sb, camp, only) {
  const evs = U.campEvents(camp);
  for (let i = 0; i < evs.length; i++) {
    if (only && only !== i + 1) continue;
    if (!(evs[i].cap > 0)) continue;
    const n = await eventCount(sb, camp.campaign_id, i + 1);
    if (n >= evs[i].cap) return { no: i + 1, name: evs[i].name, cap: evs[i].cap, count: n };
  }
  return null;
}

// Pauses the campaign if a cap is full. Never throws: a failure here must not break a postback.
async function enforceCaps(sb, camp, only) {
  try {
    if (String(camp.status || 'ACTIVE').toUpperCase() !== 'ACTIVE') return null;
    const hit = await capHit(sb, camp, only);
    if (!hit) return null;
    const reason = 'Auto-paused: cap reached for event "' + hit.name + '" (' + hit.count + '/' + hit.cap + ')';
    let r = await sb.from('campaigns').update({ status: 'PAUSED', paused_reason: reason }).eq('campaign_id', camp.campaign_id).eq('status', 'ACTIVE').select('campaign_id');
    if (r.error && /paused_reason/i.test(String(r.error.message || '') + String(r.error.details || ''))) {   // SQL v7 not run yet: still pause
      r = await sb.from('campaigns').update({ status: 'PAUSED' }).eq('campaign_id', camp.campaign_id).eq('status', 'ACTIVE').select('campaign_id');
    }
    if (r.error) throw r.error;
    console.log('[caps]', camp.campaign_id, reason);
    return hit;
  } catch (e) { console.error('[caps] could not check caps for', camp && camp.campaign_id, e.message); return null; }
}

module.exports = { eventCount, capHit, enforceCaps };
