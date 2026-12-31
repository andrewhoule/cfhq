// Apply only to completed agreements. Effective dates are inclusive.
export const effectiveStatus = sql => sql`CASE
  WHEN end_date < (now() AT TIME ZONE 'America/New_York')::date THEN 'expired'
  WHEN start_date > (now() AT TIME ZONE 'America/New_York')::date THEN 'pending'
  ELSE 'active'
END`;
