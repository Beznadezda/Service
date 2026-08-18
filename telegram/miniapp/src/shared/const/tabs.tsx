import { RoutePath } from 'shared/config/routeConfig/routeConfig';
import { TabProps } from 'widgets/TabBar';

export const tabs: TabProps[] = [
  { title: 'Главная', path: RoutePath.main, icon: '🏠' },
  { title: 'ШП', path: RoutePath.shot_plans, icon: '🎬' },
];
