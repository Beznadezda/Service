import { MainPage } from 'pages/MainPage';
import { NotFoundPage } from 'pages/NotFoundPage';
import { ShotPlanListPage } from 'pages/ShotPlanListPage';
import { ShotPlanPage } from 'pages/ShotPlanPage';
import { WelcomePage } from 'pages/WelcomePage';
import { RouteProps } from 'react-router-dom';

export interface MyAppRoutes {
  hideLayout?: boolean;
}

export enum AppRoutes {
  MAIN = 'main',
  WELCOME = 'welcome',
  SHOT_PLANS = 'shot_plans',
  SHOT_PLAN = 'shot_plan',
  // ДОЛЖНО БЫТЬ ПОСЛЕДНИМ
  NOT_FOUND = 'not_found',
}

export const RoutePath: Record<AppRoutes, string> = {
  [AppRoutes.MAIN]: '/main',
  [AppRoutes.WELCOME]: '/',
  [AppRoutes.SHOT_PLANS]: '/shot-plans',
  [AppRoutes.SHOT_PLAN]: '/shot-plans/:id',
  // ДОЛЖНО БЫТЬ ПОСЛЕДНИМ
  [AppRoutes.NOT_FOUND]: '*',
};

export const routeConfig: Record<AppRoutes, RouteProps & MyAppRoutes> = {
  [AppRoutes.MAIN]: {
    path: RoutePath.main,
    element: <MainPage />,
  },
  [AppRoutes.WELCOME]: {
    path: RoutePath.welcome,
    element: <WelcomePage />,
    hideLayout: true,
  },
  [AppRoutes.SHOT_PLANS]: {
    path: RoutePath.shot_plans,
    element: <ShotPlanListPage />,
  },
  [AppRoutes.SHOT_PLAN]: {
    path: RoutePath.shot_plan,
    element: <ShotPlanPage />,
    hideLayout: true,
  },
  // ДОЛЖНО БЫТЬ ПОСЛЕДНИМ
  [AppRoutes.NOT_FOUND]: {
    path: RoutePath.not_found,
    element: <NotFoundPage />,
  },
};
