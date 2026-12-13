/**
 * Canonical Mapping of legacy Visulate PHP entrypoint scripts and obsolete routes
 * to modern responsive Nuxt 3 routes.
 */
export const LEGACY_PHP_ROUTE_MAP: Record<string, string> = {
  // Business & Portfolio Summary
  'property_home_summary.php': '/business/summary',
  'property_home_summary-others.php': '/business/summary',
  'property_home_summary-buyer.php': '/business/summary',
  'property_business_units.php': '/business/units',
  'property_partners.php': '/business/partners',
  'property_partners-partner.php': '/business/partners',
  'property_partners-search.php': '/business/partners',
  'property_supplier.php': '/business/vendors',
  'property_supplier-supplier.php': '/business/vendors',
  'property_supplier-search.php': '/business/vendors',
  'property_section8.php': '/business/section8',
  'property_section8-section8.php': '/business/section8',
  'property_section8-search.php': '/business/section8',
  'business_reports.php': '/business/reports',

  // Properties & Estimates
  'property_details.php': '/properties',
  'property_summary.php': '/properties/summary',
  'property_finance.php': '/properties/finance',
  'property_estimates.php': '/properties/estimates',
  'property_sales.php': '/properties/sales',
  'property_expence.php': '/properties/expenses',

  // Tenants & Leases
  'tenant_tenants.php': '/tenants',
  'tenant_peoples.php': '/tenants/people',
  'tenant_peoples-people.php': '/tenants/people',
  'tenant_peoples-search.php': '/tenants/people',
  'tenant_agreements.php': '/tenants/agreements',
  'tenant_actions.php': '/tenants/actions',

  // Financials & Accounting
  'payment_receiveable.php': '/billing',
  'payment_payable.php': '/financials/payables',
  'payment_journal.php': '/financials/journal',
  'payment_ledger.php': '/accounting/trial-balance',
  'payment_accounts.php': '/financials/accounts',
  'payment_rules.php': '/financials/rules',
  'payment_reports.php': '/financials/reports',

  // Advertising & Syndication
  'advertise.php': '/advertise',
  'advertise_properties.php': '/advertise/properties',
  'advertise_agreements.php': '/advertise/agreements',

  // System Administration
  'admin_users.php': '/admin/users',
  'admin_assignments.php': '/admin/assignments',
  'admin_business_units.php': '/admin/business-units',
  'admin_messages.php': '/admin/messages',
  'admin_menus.php': '/admin/menus',

  // Content, Public & Tools
  'city_data.php': '/business/reports',
  'city_data-data.php': '/business/reports',
  'city_data-description.php': '/business/reports',
  'calc.php': '/properties/estimates',
  'visulate_search.php': '/search',
  'get_spreadsheet.php': '/properties',
  'save_as_spreadsheet.php': '/properties',
  'dbcontent.php': '/content',
};

/**
 * Resolves any route or link (legacy .php or modern path) to a clean Nuxt route.
 */
export function resolveModernRoute(href: string | null | undefined): string {
  if (!href || href === '#' || href.trim() === '') {
    return '#';
  }

  const cleanHref = href.trim();

  // If already an absolute external link (http:// or https://), return as-is
  if (/^https?:\/\//i.test(cleanHref)) {
    return cleanHref;
  }

  // Extract base filename (without leading slash or query params)
  const pathWithoutQuery = cleanHref.split('?')[0].replace(/^\/+/, '');
  const queryPart = cleanHref.includes('?') ? '?' + cleanHref.split('?').slice(1).join('?') : '';

  // Direct lookup in legacy PHP map
  if (LEGACY_PHP_ROUTE_MAP[pathWithoutQuery]) {
    if (pathWithoutQuery === 'property_details.php' && queryPart) {
      const match = queryPart.match(/PROP_ID=([0-9]+)/i);
      if (match && match[1]) {
        return `/properties/${match[1]}`;
      }
    }
    return LEGACY_PHP_ROUTE_MAP[pathWithoutQuery];
  }

  // If ends with .php, strip .php extension and ensure leading slash
  if (pathWithoutQuery.endsWith('.php')) {
    const slug = pathWithoutQuery.slice(0, -4).replace(/_/g, '-');
    return `/${slug}`;
  }

  // Ensure internal route has leading slash
  return cleanHref.startsWith('/') ? cleanHref : `/${cleanHref}`;
}

/**
 * Resolves a navigation tab's canonical route while disambiguating legacy/public tabs
 * (e.g., Florida / visulate_search / public dbcontent) so they never collide with
 * operational domains such as /properties or /business/summary.
 */
export function resolveTabRoute(
  tabName: string,
  tabHref: string | null | undefined,
  parentTab?: string | null
): string {
  const resolved = resolveModernRoute(tabHref);
  const name = (tabName || '').trim().toLowerCase();
  const parent = (parentTab || '').trim().toLowerCase();

  // Disambiguate legacy Florida / Visulate Search root tab (previously mapped to /properties)
  if (name === 'visulate_search' || name.startsWith('visulate_search')) {
    if (resolved === '#' || resolved === '/properties' || resolved === '/business/summary') {
      return '/search';
    }
  }

  // Disambiguate legacy public / Florida CMS content tabs (previously mapped to /business/summary or /properties)
  if (name === 'public' || name === 'florida') {
    if (resolved === '#' || resolved === '/properties' || resolved === '/business/summary' || resolved === '/content') {
      return '/content';
    }
  }

  if (parent === 'public' || parent === 'florida' || parent === 'visulate_search') {
    if (resolved === '#' || resolved === '/properties' || resolved === '/business/summary' || resolved === '/content') {
      return `/content/${encodeURIComponent(tabName)}`;
    }
  }

  // Any other dbcontent tab gets its own unique content route
  if (resolved === '/content' && parent) {
    return `/content/${encodeURIComponent(tabName)}`;
  }

  return resolved;
}
