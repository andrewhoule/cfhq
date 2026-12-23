const getTodayInNewYork = () => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date()).filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
};

export const getMaintenanceStatus = person => {
  if (person.maintenanceSigningStatus) return person.maintenanceSigningStatus;
  if (person.maintenanceAgreementEndsOn) {
    return person.maintenanceAgreementEndsOn >= getTodayInNewYork() ? 'active' : 'expired';
  }
  return person.maintenanceAgreementSentOn ? 'pending' : null;
};

export const maintenanceStatusLabel = status => ({
  pending: 'Pending',
  'partially-signed': 'Partially Signed',
  active: 'Active',
  expired: 'Expired',
})[status] || 'None';
