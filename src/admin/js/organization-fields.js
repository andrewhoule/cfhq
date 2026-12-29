export async function loadOrganizations() {
  const response = await fetch('/.netlify/functions/organizations?choices=1');
  if (!response.ok) throw new Error('Unable to load organizations.');
  return (await response.json()).organizations;
}

export function suggestOrganizations(input, organizations) {
  const options = new Set(organizations.map(org => org.name));
  input.list.replaceChildren(...Array.from(options, name => new Option(name, name)));
}

export function addOrganizationOptions(select, organizations) {
  for (const org of organizations) select.add(new Option(org.name, org.id));
}
