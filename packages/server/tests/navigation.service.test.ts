/// <reference path="./test_runner.d.ts" />
import assert from 'assert';
import { NavigationService } from '../src/domains/navigation/navigation.service';
import { NotFoundError, ValidationError } from '../src/errors';
import { MockDatabasePool } from './test_helper';

describe('NavigationService & Dynamic Menu Tests', () => {
  let pool: MockDatabasePool;
  let service: NavigationService;

  beforeEach(() => {
    pool = new MockDatabasePool();
    service = new NavigationService(pool);
  });

  it('1. Retrieves canonical system user roles', async () => {
    const roles = await service.listRoles();
    assert.ok(Array.isArray(roles));
    assert.ok(roles.length >= 5);
    const roleNames = roles.map((r) => r.roleName);
    assert.ok(roleNames.includes('ADMIN'));
    assert.ok(roleNames.includes('MANAGER'));
    assert.ok(roleNames.includes('OWNER'));
    assert.ok(roleNames.includes('BOOKKEEPING'));
  });

  it('2. Retrieves hierarchical L1 tabs and nested L2 subtabs', async () => {
    const tabs = await service.getNavigationTabs();
    assert.ok(Array.isArray(tabs));
    assert.ok(tabs.length >= 3);

    const homeTab = tabs.find((t) => t.tabName === 'home');
    assert.ok(homeTab, 'home root tab exists');
    assert.ok(Array.isArray(homeTab.subtabs), 'home has subtabs');
    assert.ok(homeTab.subtabs.length >= 2, 'home has 2 or more child subtabs');
    assert.strictEqual(homeTab.subtabs[0].tabName, 'property_home_summary');
  });

  it('3. Filters navigation tabs by role persona (OWNER vs MANAGER)', async () => {
    const ownerTabs = await service.getNavigationTabs('OWNER');
    const ownerTabNames = ownerTabs.map((t) => t.tabName);
    assert.ok(ownerTabNames.includes('home'));
    assert.ok(ownerTabNames.includes('financials'));
    assert.ok(!ownerTabNames.includes('properties'), 'Properties tab excluded from OWNER');

    const managerTabs = await service.getNavigationTabs('MANAGER');
    const managerTabNames = managerTabs.map((t) => t.tabName);
    assert.ok(managerTabNames.includes('properties'), 'Properties tab included for MANAGER');
  });

  it('4. Assembles complete role navigation tree for client state hydration', async () => {
    const tree = await service.getRoleNavigationTree('MANAGER');
    assert.strictEqual(tree.role, 'MANAGER');
    assert.strictEqual(tree.roleDescription, 'Property Manager');
    assert.ok(Array.isArray(tree.tabs));
    assert.ok(tree.tabs.length > 0);
  });

  it('5. Retrieves Level 3 contextual side navigation menus, pages, and links', async () => {
    const menus = await service.getMenusForTab('home');
    assert.ok(Array.isArray(menus));
    assert.strictEqual(menus.length, 1);
    const menu = menus[0];
    assert.strictEqual(menu.menuName, 'overview');
    assert.strictEqual(menu.menuTitle, 'Portfolio Overview');
    assert.ok(Array.isArray(menu.pages));
    assert.strictEqual(menu.pages.length, 1);
    assert.strictEqual(menu.pages[0].pageName, 'dashboard');
    assert.ok(Array.isArray(menu.links));
    assert.strictEqual(menu.links.length, 1);
    assert.strictEqual(menu.links[0].linkTitle, 'External Report');
  });

  it('6. Retrieves specific page content by tab, menu, and pageName', async () => {
    const page = await service.getPageContent('home', 'overview', 'dashboard', '1');
    assert.strictEqual(page.pageName, 'dashboard');
    assert.strictEqual(page.pageTitle, 'Executive Dashboard');
    assert.ok(page.bodyContent?.includes('Consolidated operational summary'));

    await assert.rejects(
      async () => {
        await service.getPageContent('home', 'overview', 'nonexistent', '1');
      },
      NotFoundError
    );
  });

  it('7. Creates or updates a navigation tab with role assignments', async () => {
    const newTab = await service.createTab({
      tabName: 'reports',
      tabTitle: 'Reports & Analytics',
      displaySeq: 40,
      tabHref: '/reports',
      roles: ['ADMIN', 'MANAGER'],
    });

    assert.strictEqual(newTab.tabName, 'reports');
    assert.strictEqual(newTab.tabTitle, 'Reports & Analytics');
    assert.ok(pool.menuTabs.has('reports'));
  });

  it('8. Manages Level 3 menus, pages, and links with clean deletions', async () => {
    // Create new menu
    const menu = await service.createMenu({
      tabName: 'home',
      menuName: 'documents',
      menuTitle: 'Document Templates',
      displaySeq: 20,
    });
    assert.strictEqual(menu.menuName, 'documents');

    // Create page within menu
    const page = await service.createPage({
      tabName: 'home',
      menuName: 'documents',
      pageName: 'lease_agreement',
      pageTitle: 'Standard Lease Template',
      bodyContent: '<p>Standard Residential Lease Template</p>',
    });
    assert.strictEqual(page.pageName, 'lease_agreement');

    // Create link within menu
    const link = await service.createLink({
      tabName: 'home',
      menuName: 'documents',
      linkTitle: 'Florida Bar Leases',
      linkUrl: 'https://floridabar.org/forms',
    });
    assert.strictEqual(link.linkTitle, 'Florida Bar Leases');

    // Delete link
    await service.deleteLink('home', 'documents', 'Florida Bar Leases');

    // Delete page
    await service.deletePage('home', 'documents', 'lease_agreement', '1');

    // Delete menu
    await service.deleteMenu('home', 'documents');

    // Delete tab
    await service.createTab({ tabName: 'temp_tab', tabTitle: 'Temporary' });
    assert.ok(pool.menuTabs.has('temp_tab'));
    await service.deleteTab('temp_tab');
    assert.ok(!pool.menuTabs.has('temp_tab'));
  });
});
