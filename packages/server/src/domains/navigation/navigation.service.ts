import { IDatabasePool } from '../../db';
import { NotFoundError, ValidationError } from '../../errors';
import {
  CreateLinkInput,
  CreateMenuInput,
  CreatePageInput,
  CreateTabInput,
  MenuLink,
  MenuPage,
  MenuSection,
  MenuTab,
  RoleNavigationTree,
  UserRole,
} from './navigation.types';
import { resolveModernRoute, resolveTabRoute } from './route-mapper';

export class NavigationService {
  constructor(private pool: IDatabasePool) {}

  /**
   * Retrieves all canonical system user roles.
   */
  async listRoles(): Promise<UserRole[]> {
    const sql = `
      SELECT role_id, role_name, description
      FROM rnt_user_roles
      ORDER BY role_id ASC;
    `;
    const { rows } = await this.pool.query(sql);
    return rows.map((r: any) => ({
      roleId: Number(r.role_id),
      roleName: r.role_name,
      description: r.description || null,
    }));
  }

  /**
   * Retrieves navigation tabs, optionally filtered by a specific user role.
   * Assembles top-level Level 1 (L1) tabs and nests child Level 2 (L2) subtabs.
   */
  async getNavigationTabs(roleName?: string): Promise<MenuTab[]> {
    let sql: string;
    const params: any[] = [];

    if (roleName && roleName.trim()) {
      sql = `
        SELECT DISTINCT
          t.tab_name,
          t.tab_title,
          CASE WHEN LOWER(t.parent_tab) = 'pc' THEN NULL ELSE t.parent_tab END AS parent_tab,
          t.display_seq,
          t.tab_href,
          t.created_at,
          t.updated_at
        FROM rnt_menu_tabs t
        JOIN rnt_menu_roles mr ON t.tab_name = mr.tab_name
        JOIN rnt_user_roles ur ON mr.role_id = ur.role_id
        WHERE UPPER(ur.role_name) = UPPER($1)
          AND LOWER(t.tab_name) <> 'mobi'
          AND LOWER(t.tab_name) <> 'pc'
          AND (t.parent_tab IS NULL OR LOWER(t.parent_tab) <> 'mobi')
          AND LOWER(t.tab_name) NOT LIKE 'mobi_%'
        ORDER BY t.display_seq ASC, t.tab_title ASC;
      `;
      params.push(roleName.trim());
    } else {
      sql = `
        SELECT
          t.tab_name,
          t.tab_title,
          CASE WHEN LOWER(t.parent_tab) = 'pc' THEN NULL ELSE t.parent_tab END AS parent_tab,
          t.display_seq,
          t.tab_href,
          t.created_at,
          t.updated_at
        FROM rnt_menu_tabs t
        WHERE LOWER(t.tab_name) <> 'mobi'
          AND LOWER(t.tab_name) <> 'pc'
          AND (t.parent_tab IS NULL OR LOWER(t.parent_tab) <> 'mobi')
          AND LOWER(t.tab_name) NOT LIKE 'mobi_%'
        ORDER BY t.display_seq ASC, t.tab_title ASC;
      `;
    }

    const { rows } = await this.pool.query(sql, params);
    const tabs: MenuTab[] = rows.map((r: any) => ({
      tabName: r.tab_name,
      tabTitle: r.tab_title,
      parentTab: r.parent_tab || null,
      displaySeq: Number(r.display_seq || 0),
      tabHref: resolveTabRoute(r.tab_name, r.tab_href, r.parent_tab || null),
      subtabs: [],
      createdAt: r.created_at ? new Date(r.created_at).toISOString() : undefined,
      updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : undefined,
    }));

    // If filtering by role, also ensure parent L1 tabs are included if child subtabs match
    if (roleName && tabs.length > 0) {
      const parentNamesNeeded = new Set<string>();
      tabs.forEach((t) => {
        if (t.parentTab) parentNamesNeeded.add(t.parentTab);
      });

      const existingNames = new Set(tabs.map((t) => t.tabName));
      const missingParentNames = Array.from(parentNamesNeeded).filter((p) => !existingNames.has(p));

      if (missingParentNames.length > 0) {
        const parentSql = `
          SELECT tab_name, tab_title,
                 CASE WHEN LOWER(parent_tab) = 'pc' THEN NULL ELSE parent_tab END AS parent_tab,
                 display_seq, tab_href, created_at, updated_at
          FROM rnt_menu_tabs
          WHERE tab_name = ANY($1)
            AND LOWER(tab_name) <> 'mobi'
            AND LOWER(tab_name) <> 'pc'
          ORDER BY display_seq ASC;
        `;
        const { rows: parentRows } = await this.pool.query(parentSql, [missingParentNames]);
        parentRows.forEach((r: any) => {
          tabs.push({
            tabName: r.tab_name,
            tabTitle: r.tab_title,
            parentTab: r.parent_tab || null,
            displaySeq: Number(r.display_seq || 0),
            tabHref: resolveTabRoute(r.tab_name, r.tab_href, r.parent_tab || null),
            subtabs: [],
            createdAt: r.created_at ? new Date(r.created_at).toISOString() : undefined,
            updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : undefined,
          });
        });
      }
    }

    // Assemble hierarchical L1 -> L2 tree
    const tabMap = new Map<string, MenuTab>();
    tabs.forEach((t) => tabMap.set(t.tabName, t));

    const rootTabs: MenuTab[] = [];
    tabs.forEach((t) => {
      if (!t.parentTab) {
        rootTabs.push(t);
      } else {
        const parent = tabMap.get(t.parentTab);
        if (parent) {
          parent.subtabs = parent.subtabs || [];
          parent.subtabs.push(t);
          parent.subtabs.sort((a, b) => a.displaySeq - b.displaySeq);
        } else {
          // If parent not found, treat as root
          rootTabs.push(t);
        }
      }
    });

    rootTabs.sort((a, b) => a.displaySeq - b.displaySeq);
    return rootTabs;
  }

  /**
   * Retrieves Level 3 contextual side navigation menus, pages, and links within a tab.
   * Supports case-insensitive lookup, parent_tab fallback (when menus are anchored on the
   * L1 tab rather than the L2 subtab), and deduplication of multi-subpage CMS entries.
   */
  async getMenusForTab(tabName: string, parentTab?: string): Promise<MenuSection[]> {
    if (!tabName) throw new ValidationError('tabName is required');

    // 1. Fetch menus for requested tab (exact tab_name or parent_tab match, case-insensitive)
    const menuSql = `
      SELECT tab_name, menu_name, parent_tab, menu_title, display_seq, created_at, updated_at
      FROM rnt_menus
      WHERE LOWER(tab_name) = LOWER($1) OR LOWER(parent_tab) = LOWER($1)
      ORDER BY display_seq ASC, menu_title ASC;
    `;
    let { rows: menuRows } = await this.pool.query(menuSql, [tabName]);

    // 1b. If no menus are defined on the L2 tab directly, fall back to its parent L1 tab
    if (menuRows.length === 0) {
      let fallbackParent = parentTab && parentTab.trim() ? parentTab.trim() : null;
      if (!fallbackParent) {
        const parentLookupSql = `
          SELECT CASE WHEN LOWER(parent_tab) = 'pc' THEN NULL ELSE parent_tab END AS parent_tab
          FROM rnt_menu_tabs
          WHERE LOWER(tab_name) = LOWER($1)
          LIMIT 1;
        `;
        const { rows: tabRows } = await this.pool.query(parentLookupSql, [tabName]);
        fallbackParent = tabRows[0]?.parent_tab || null;
      }

      if (fallbackParent && fallbackParent.toLowerCase() !== tabName.toLowerCase()) {
        const fallbackRes = await this.pool.query(menuSql, [fallbackParent]);
        menuRows = fallbackRes.rows;
      }
    }

    if (menuRows.length === 0) {
      return [];
    }

    // Collect distinct tab_name keys present in matched menu rows so pages/links always resolve
    const matchedTabNamesLower = Array.from(
      new Set(menuRows.map((m: any) => String(m.tab_name).toLowerCase()))
    );

    // 2. Fetch pages for all matched menu tab names
    const pageSql = `
      SELECT tab_name, menu_name, page_name, sub_page, page_title, display_seq
      FROM rnt_menu_pages
      WHERE LOWER(tab_name) = ANY($1)
      ORDER BY display_seq ASC, page_title ASC;
    `;
    const { rows: pageRows } = await this.pool.query(pageSql, [matchedTabNamesLower]);

    // 3. Fetch links for all matched menu tab names
    const linkSql = `
      SELECT tab_name, menu_name, link_title, link_url, display_seq, created_at, updated_at
      FROM rnt_menu_links
      WHERE LOWER(tab_name) = ANY($1)
      ORDER BY display_seq ASC, link_title ASC;
    `;
    const { rows: linkRows } = await this.pool.query(linkSql, [matchedTabNamesLower]);

    return menuRows.map((m: any) => {
      const mTabLower = String(m.tab_name).toLowerCase();
      const mMenuLower = String(m.menu_name).toLowerCase();

      // Deduplicate multi-subpage CMS entries per (menu_name, page_name), keeping lowest display_seq
      // (matches legacy PHP RNTMenu::getTreeMenuL3 row_number() over partition)
      const seenPages = new Set<string>();
      const pages = pageRows
        .filter(
          (p: any) =>
            String(p.tab_name).toLowerCase() === mTabLower &&
            String(p.menu_name).toLowerCase() === mMenuLower
        )
        .filter((p: any) => {
          const key = String(p.page_name).toLowerCase();
          if (seenPages.has(key)) return false;
          seenPages.add(key);
          return true;
        })
        .map((p: any) => ({
          tabName: p.tab_name,
          menuName: p.menu_name,
          pageName: p.page_name,
          subPage: p.sub_page,
          pageTitle: p.page_title,
          displaySeq: Number(p.display_seq || 0),
        }));

      const links = linkRows
        .filter(
          (l: any) =>
            String(l.tab_name).toLowerCase() === mTabLower &&
            String(l.menu_name).toLowerCase() === mMenuLower
        )
        .map((l: any) => ({
          tabName: l.tab_name,
          menuName: l.menu_name,
          linkTitle: l.link_title,
          linkUrl: resolveModernRoute(l.link_url),
          displaySeq: Number(l.display_seq || 0),
          createdAt: l.created_at ? new Date(l.created_at).toISOString() : undefined,
          updatedAt: l.updated_at ? new Date(l.updated_at).toISOString() : undefined,
        }));

      return {
        tabName: m.tab_name,
        menuName: m.menu_name,
        parentTab: m.parent_tab || null,
        menuTitle: m.menu_title,
        displaySeq: Number(m.display_seq || 0),
        pages,
        links,
        createdAt: m.created_at ? new Date(m.created_at).toISOString() : undefined,
        updatedAt: m.updated_at ? new Date(m.updated_at).toISOString() : undefined,
      };
    });
  }

  /**
   * Retrieves specific page content by tab, menu, and page identifier.
   */
  async getPageContent(
    tabName: string,
    menuName: string,
    pageName: string,
    subPage: string = '1'
  ): Promise<MenuPage> {
    const sql = `
      SELECT tab_name, menu_name, page_name, sub_page, page_title, display_seq,
             header_content, body_content, created_at, updated_at
      FROM rnt_menu_pages
      WHERE LOWER(tab_name) = LOWER($1)
        AND LOWER(menu_name) = LOWER($2)
        AND LOWER(page_name) = LOWER($3)
        AND LOWER(sub_page) = LOWER($4);
    `;
    let { rows } = await this.pool.query(sql, [tabName, menuName, pageName, subPage]);
    if (rows.length === 0) {
      // Fallback to first available sub_page for this (tab, menu, page)
      const fallbackSql = `
        SELECT tab_name, menu_name, page_name, sub_page, page_title, display_seq,
               header_content, body_content, created_at, updated_at
        FROM rnt_menu_pages
        WHERE LOWER(tab_name) = LOWER($1)
          AND LOWER(menu_name) = LOWER($2)
          AND LOWER(page_name) = LOWER($3)
        ORDER BY display_seq ASC
        LIMIT 1;
      `;
      const fallbackRes = await this.pool.query(fallbackSql, [tabName, menuName, pageName]);
      rows = fallbackRes.rows;
    }
    if (rows.length === 0) {
      throw new NotFoundError('MenuPage', `${tabName}/${menuName}/${pageName}`);
    }
    const r = rows[0];
    return {
      tabName: r.tab_name,
      menuName: r.menu_name,
      pageName: r.page_name,
      subPage: r.sub_page,
      pageTitle: r.page_title,
      displaySeq: Number(r.display_seq || 0),
      headerContent: r.header_content || null,
      bodyContent: r.body_content || null,
      createdAt: r.created_at ? new Date(r.created_at).toISOString() : undefined,
      updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : undefined,
    };
  }

  /**
   * Retrieves complete role navigation tree for client-side state hydration.
   */
  async getRoleNavigationTree(roleName: string): Promise<RoleNavigationTree> {
    const cleanRole = roleName ? roleName.trim().toUpperCase() : 'MANAGER';

    // Verify role exists
    const roleSql = `SELECT role_id, role_name, description FROM rnt_user_roles WHERE UPPER(role_name) = $1;`;
    const { rows: roleRows } = await this.pool.query(roleSql, [cleanRole]);
    const roleDesc = roleRows.length > 0 ? roleRows[0].description : null;

    const tabs = await this.getNavigationTabs(cleanRole);
    return {
      role: cleanRole,
      roleDescription: roleDesc,
      tabs,
    };
  }

  /**
   * Creates or updates a menu tab (administrative configuration).
   */
  async createTab(input: CreateTabInput): Promise<MenuTab> {
    if (!input.tabName || !input.tabTitle) {
      throw new ValidationError('tabName and tabTitle are required');
    }

    return this.pool.transaction(async (client) => {
      const insertSql = `
        INSERT INTO rnt_menu_tabs (tab_name, tab_title, parent_tab, display_seq, tab_href)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (tab_name) DO UPDATE
        SET tab_title = EXCLUDED.tab_title,
            parent_tab = EXCLUDED.parent_tab,
            display_seq = EXCLUDED.display_seq,
            tab_href = EXCLUDED.tab_href
        RETURNING tab_name, tab_title, parent_tab, display_seq, tab_href, created_at, updated_at;
      `;
      const { rows } = await client.query(insertSql, [
        input.tabName,
        input.tabTitle,
        input.parentTab || null,
        input.displaySeq || 0,
        input.tabHref || null,
      ]);

      if (input.roles && input.roles.length > 0) {
        for (const roleName of input.roles) {
          const { rows: rRows } = await client.query(
            'SELECT role_id FROM rnt_user_roles WHERE UPPER(role_name) = UPPER($1)',
            [roleName]
          );
          if (rRows.length > 0) {
            await client.query(
              `INSERT INTO rnt_menu_roles (tab_name, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING;`,
              [input.tabName, rRows[0].role_id]
            );
          }
        }
      }

      const r = rows[0];
      return {
        tabName: r.tab_name,
        tabTitle: r.tab_title,
        parentTab: r.parent_tab || null,
        displaySeq: Number(r.display_seq || 0),
        tabHref: r.tab_href || null,
        roles: input.roles,
        subtabs: [],
      };
    });
  }

  /**
   * Deletes a navigation tab and its associated roles, menus, pages, and links.
   */
  async deleteTab(tabName: string): Promise<void> {
    if (!tabName) throw new ValidationError('tabName is required');
    const { rowCount } = await this.pool.query('DELETE FROM rnt_menu_tabs WHERE tab_name = $1', [tabName]);
    if (rowCount === 0) {
      throw new NotFoundError('MenuTab', tabName);
    }
  }

  /**
   * Creates or updates a Level 3 contextual side navigation menu section.
   */
  async createMenu(input: CreateMenuInput): Promise<MenuSection> {
    if (!input.tabName || !input.menuName || !input.menuTitle) {
      throw new ValidationError('tabName, menuName, and menuTitle are required');
    }

    const sql = `
      INSERT INTO rnt_menus (tab_name, menu_name, parent_tab, menu_title, display_seq)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (tab_name, menu_name) DO UPDATE
      SET menu_title = EXCLUDED.menu_title,
          parent_tab = EXCLUDED.parent_tab,
          display_seq = EXCLUDED.display_seq
      RETURNING tab_name, menu_name, parent_tab, menu_title, display_seq, created_at, updated_at;
    `;

    const { rows } = await this.pool.query(sql, [
      input.tabName,
      input.menuName,
      input.parentTab || null,
      input.menuTitle,
      input.displaySeq || 0,
    ]);

    const m = rows[0];
    return {
      tabName: m.tab_name,
      menuName: m.menu_name,
      parentTab: m.parent_tab || null,
      menuTitle: m.menu_title,
      displaySeq: Number(m.display_seq || 0),
      pages: [],
      links: [],
      createdAt: m.created_at ? new Date(m.created_at).toISOString() : undefined,
      updatedAt: m.updated_at ? new Date(m.updated_at).toISOString() : undefined,
    };
  }

  /**
   * Deletes a Level 3 menu section.
   */
  async deleteMenu(tabName: string, menuName: string): Promise<void> {
    if (!tabName || !menuName) throw new ValidationError('tabName and menuName are required');
    const { rowCount } = await this.pool.query(
      'DELETE FROM rnt_menus WHERE tab_name = $1 AND menu_name = $2',
      [tabName, menuName]
    );
    if (rowCount === 0) {
      throw new NotFoundError('MenuSection', `${tabName}/${menuName}`);
    }
  }

  /**
   * Creates or updates a content page within a menu.
   */
  async createPage(input: CreatePageInput): Promise<MenuPage> {
    if (!input.tabName || !input.menuName || !input.pageName || !input.pageTitle) {
      throw new ValidationError('tabName, menuName, pageName, and pageTitle are required');
    }

    const subPage = input.subPage || '1';
    const sql = `
      INSERT INTO rnt_menu_pages (
        tab_name, menu_name, page_name, sub_page, page_title, display_seq, header_content, body_content
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (tab_name, menu_name, page_name, sub_page) DO UPDATE
      SET page_title = EXCLUDED.page_title,
          display_seq = EXCLUDED.display_seq,
          header_content = EXCLUDED.header_content,
          body_content = EXCLUDED.body_content
      RETURNING tab_name, menu_name, page_name, sub_page, page_title, display_seq, header_content, body_content, created_at, updated_at;
    `;

    const { rows } = await this.pool.query(sql, [
      input.tabName,
      input.menuName,
      input.pageName,
      subPage,
      input.pageTitle,
      input.displaySeq || 0,
      input.headerContent || null,
      input.bodyContent || null,
    ]);

    const r = rows[0];
    return {
      tabName: r.tab_name,
      menuName: r.menu_name,
      pageName: r.page_name,
      subPage: r.sub_page,
      pageTitle: r.page_title,
      displaySeq: Number(r.display_seq || 0),
      headerContent: r.header_content || null,
      bodyContent: r.body_content || null,
      createdAt: r.created_at ? new Date(r.created_at).toISOString() : undefined,
      updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : undefined,
    };
  }

  /**
   * Deletes a page within a menu.
   */
  async deletePage(tabName: string, menuName: string, pageName: string, subPage: string = '1'): Promise<void> {
    if (!tabName || !menuName || !pageName) {
      throw new ValidationError('tabName, menuName, and pageName are required');
    }
    const { rowCount } = await this.pool.query(
      'DELETE FROM rnt_menu_pages WHERE tab_name = $1 AND menu_name = $2 AND page_name = $3 AND sub_page = $4',
      [tabName, menuName, pageName, subPage]
    );
    if (rowCount === 0) {
      throw new NotFoundError('MenuPage', `${tabName}/${menuName}/${pageName}/${subPage}`);
    }
  }

  /**
   * Creates or updates a hypertext navigation link in a menu.
   */
  async createLink(input: CreateLinkInput): Promise<MenuLink> {
    if (!input.tabName || !input.menuName || !input.linkTitle || !input.linkUrl) {
      throw new ValidationError('tabName, menuName, linkTitle, and linkUrl are required');
    }

    const sql = `
      INSERT INTO rnt_menu_links (tab_name, menu_name, link_title, link_url, display_seq)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (tab_name, menu_name, link_title) DO UPDATE
      SET link_url = EXCLUDED.link_url,
          display_seq = EXCLUDED.display_seq
      RETURNING tab_name, menu_name, link_title, link_url, display_seq, created_at, updated_at;
    `;

    const { rows } = await this.pool.query(sql, [
      input.tabName,
      input.menuName,
      input.linkTitle,
      input.linkUrl,
      input.displaySeq || 0,
    ]);

    const l = rows[0];
    return {
      tabName: l.tab_name,
      menuName: l.menu_name,
      linkTitle: l.link_title,
      linkUrl: l.link_url,
      displaySeq: Number(l.display_seq || 0),
      createdAt: l.created_at ? new Date(l.created_at).toISOString() : undefined,
      updatedAt: l.updated_at ? new Date(l.updated_at).toISOString() : undefined,
    };
  }

  /**
   * Deletes a navigation link from a menu.
   */
  async deleteLink(tabName: string, menuName: string, linkTitle: string): Promise<void> {
    if (!tabName || !menuName || !linkTitle) {
      throw new ValidationError('tabName, menuName, and linkTitle are required');
    }
    const { rowCount } = await this.pool.query(
      'DELETE FROM rnt_menu_links WHERE tab_name = $1 AND menu_name = $2 AND link_title = $3',
      [tabName, menuName, linkTitle]
    );
    if (rowCount === 0) {
      throw new NotFoundError('MenuLink', `${tabName}/${menuName}/${linkTitle}`);
    }
  }
}
