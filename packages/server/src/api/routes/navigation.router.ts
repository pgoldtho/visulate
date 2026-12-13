import { Request, Response, Router } from 'express';
import { NavigationService } from '../../domains/navigation/navigation.service';
import { ValidationError } from '../../errors';

export function createNavigationRouter(navService: NavigationService): Router {
  const router = Router();

  /**
   * GET /api/v1/navigation/roles
   * Lists all available user roles (e.g., OWNER, MANAGER, BOOKKEEPING, BUYER, ADMIN).
   */
  router.get('/roles', async (_req: Request, res: Response, next) => {
    try {
      const roles = await navService.listRoles();
      res.json(roles);
    } catch (err) {
      next(err);
    }
  });

  /**
   * GET /api/v1/navigation/tabs
   * Lists navigation tabs (L1 tabs with nested L2 subtabs), optionally filtered by ?role=...
   */
  router.get('/tabs', async (req: Request, res: Response, next) => {
    try {
      const role = req.query.role as string | undefined;
      const tabs = await navService.getNavigationTabs(role);
      res.json(tabs);
    } catch (err) {
      next(err);
    }
  });

  /**
   * GET /api/v1/navigation/tree
   * Returns complete role-tailored navigation tree for client hydration.
   */
  router.get('/tree', async (req: Request, res: Response, next) => {
    try {
      const role = (req.query.role as string) || 'MANAGER';
      const tree = await navService.getRoleNavigationTree(role);
      res.json(tree);
    } catch (err) {
      next(err);
    }
  });

  /**
   * GET /api/v1/navigation/menus/:tabName
   * Lists Level 3 contextual side navigation menus, pages, and links for a tab.
   * Accepts optional ?parentTab=... for L2 -> L1 fallback lookup.
   */
  router.get('/menus/:tabName', async (req: Request, res: Response, next) => {
    try {
      const { tabName } = req.params;
      const parentTab = req.query.parentTab as string | undefined;
      const menus = await navService.getMenusForTab(tabName, parentTab);
      res.json(menus);
    } catch (err) {
      next(err);
    }
  });

  /**
   * GET /api/v1/navigation/pages/:tabName/:menuName/:pageName
   * Retrieves specific page content and metadata.
   */
  router.get('/pages/:tabName/:menuName/:pageName', async (req: Request, res: Response, next) => {
    try {
      const { tabName, menuName, pageName } = req.params;
      const subPage = (req.query.subPage as string) || '1';
      const page = await navService.getPageContent(tabName, menuName, pageName, subPage);
      res.json(page);
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /api/v1/navigation/tabs
   * Creates or updates a navigation tab (administrative setup).
   */
  router.post('/tabs', async (req: Request, res: Response, next) => {
    try {
      const tab = await navService.createTab(req.body);
      res.status(201).json(tab);
    } catch (err) {
      next(err);
    }
  });

  /**
   * DELETE /api/v1/navigation/tabs/:tabName
   * Deletes a navigation tab and cascades to associated menu structures.
   */
  router.delete('/tabs/:tabName', async (req: Request, res: Response, next) => {
    try {
      await navService.deleteTab(req.params.tabName);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /api/v1/navigation/menus
   * Creates or updates a Level 3 contextual side navigation menu section.
   */
  router.post('/menus', async (req: Request, res: Response, next) => {
    try {
      const menu = await navService.createMenu(req.body);
      res.status(201).json(menu);
    } catch (err) {
      next(err);
    }
  });

  /**
   * DELETE /api/v1/navigation/menus/:tabName/:menuName
   * Deletes a Level 3 menu section.
   */
  router.delete('/menus/:tabName/:menuName', async (req: Request, res: Response, next) => {
    try {
      const { tabName, menuName } = req.params;
      await navService.deleteMenu(tabName, menuName);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /api/v1/navigation/pages
   * Creates or updates a content page within a menu.
   */
  router.post('/pages', async (req: Request, res: Response, next) => {
    try {
      const page = await navService.createPage(req.body);
      res.status(201).json(page);
    } catch (err) {
      next(err);
    }
  });

  /**
   * DELETE /api/v1/navigation/pages/:tabName/:menuName/:pageName
   * Deletes a content page from a menu.
   */
  router.delete('/pages/:tabName/:menuName/:pageName', async (req: Request, res: Response, next) => {
    try {
      const { tabName, menuName, pageName } = req.params;
      const subPage = (req.query.subPage as string) || '1';
      await navService.deletePage(tabName, menuName, pageName, subPage);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /api/v1/navigation/links
   * Creates or updates a hypertext link in a menu.
   */
  router.post('/links', async (req: Request, res: Response, next) => {
    try {
      const link = await navService.createLink(req.body);
      res.status(201).json(link);
    } catch (err) {
      next(err);
    }
  });

  /**
   * DELETE /api/v1/navigation/links/:tabName/:menuName/:linkTitle
   * Deletes a navigation link from a menu.
   */
  router.delete('/links/:tabName/:menuName/:linkTitle', async (req: Request, res: Response, next) => {
    try {
      const { tabName, menuName, linkTitle } = req.params;
      await navService.deleteLink(tabName, menuName, linkTitle);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  return router;
}
