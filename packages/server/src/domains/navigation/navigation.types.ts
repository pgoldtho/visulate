export interface UserRole {
  roleId: number;
  roleName: string;
  description?: string | null;
}

export interface MenuTab {
  tabName: string;
  tabTitle: string;
  parentTab: string | null;
  displaySeq: number;
  tabHref: string | null;
  roles?: string[];
  subtabs?: MenuTab[];
  createdAt?: string;
  updatedAt?: string;
}

export interface MenuLink {
  tabName: string;
  menuName: string;
  linkTitle: string;
  linkUrl: string;
  displaySeq: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface MenuPageSummary {
  tabName: string;
  menuName: string;
  pageName: string;
  subPage: string;
  pageTitle: string;
  displaySeq: number;
}

export interface MenuPage extends MenuPageSummary {
  headerContent?: string | null;
  bodyContent?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface MenuSection {
  tabName: string;
  menuName: string;
  parentTab: string | null;
  menuTitle: string;
  displaySeq: number;
  pages: MenuPageSummary[];
  links: MenuLink[];
  createdAt?: string;
  updatedAt?: string;
}

export interface RoleNavigationTree {
  role: string;
  roleDescription?: string | null;
  tabs: MenuTab[];
}

export interface CreateTabInput {
  tabName: string;
  tabTitle: string;
  parentTab?: string | null;
  displaySeq?: number;
  tabHref?: string | null;
  roles?: string[];
}

export interface CreateMenuInput {
  tabName: string;
  menuName: string;
  parentTab?: string | null;
  menuTitle: string;
  displaySeq?: number;
}

export interface CreatePageInput {
  tabName: string;
  menuName: string;
  pageName: string;
  subPage?: string;
  pageTitle: string;
  displaySeq?: number;
  headerContent?: string | null;
  bodyContent?: string | null;
}

export interface CreateLinkInput {
  tabName: string;
  menuName: string;
  linkTitle: string;
  linkUrl: string;
  displaySeq?: number;
}
