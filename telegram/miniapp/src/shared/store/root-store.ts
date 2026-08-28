import { ShotPlanStore } from 'entities/shotPlan';
import { WebAppStore } from './web-app-store';

export class RootStore {
  webAppStore = new WebAppStore();
  shotPlanStore = new ShotPlanStore();
}
