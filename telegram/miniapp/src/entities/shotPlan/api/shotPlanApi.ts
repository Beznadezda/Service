import { API_URL } from 'shared/api/api_url';
import { baseInstanceV1 } from 'shared/api/base';
import { ShotInput, ShotPlan, ShotPlanInput } from '../model/types';

interface CreatedResponse {
  success: boolean;
  data?: { id: number };
}

interface StoryboardResponse {
  storyboardUrl: string;
}

export const shotPlanApi = {
  async listPlans(): Promise<ShotPlan[]> {
    const { data } = await baseInstanceV1.get<ShotPlan[]>(
      API_URL.shotPlans.list,
    );
    return data ?? [];
  },

  async getPlan(id: number): Promise<ShotPlan> {
    const { data } = await baseInstanceV1.get<ShotPlan>(
      API_URL.shotPlans.byId(id),
    );
    return data;
  },

  async createPlan(input: ShotPlanInput): Promise<number> {
    const { data } = await baseInstanceV1.post<CreatedResponse>(
      API_URL.shotPlans.create,
      input,
    );
    return data.data?.id ?? 0;
  },

  async updatePlan(id: number, input: ShotPlanInput): Promise<void> {
    await baseInstanceV1.put(API_URL.shotPlans.byId(id), input);
  },

  async deletePlan(id: number): Promise<void> {
    await baseInstanceV1.delete(API_URL.shotPlans.byId(id));
  },

  async createShot(planId: number, input: ShotInput): Promise<number> {
    const { data } = await baseInstanceV1.post<CreatedResponse>(
      API_URL.shotPlans.shots(planId),
      input,
    );
    return data.data?.id ?? 0;
  },

  async updateShot(
    planId: number,
    shotId: number,
    input: ShotInput,
  ): Promise<void> {
    await baseInstanceV1.patch(API_URL.shotPlans.shot(planId, shotId), input);
  },

  async deleteShot(planId: number, shotId: number): Promise<void> {
    await baseInstanceV1.delete(API_URL.shotPlans.shot(planId, shotId));
  },

  async reorderShots(planId: number, shotIds: number[]): Promise<void> {
    await baseInstanceV1.put(API_URL.shotPlans.reorder(planId), { shotIds });
  },

  /**
   * Загрузка фото раскадровки одним запросом (multipart). Файл сохраняется на
   * сервере, в ответ приходит публичная ссылка. axios сам выставит корректный
   * Content-Type с boundary для FormData.
   */
  async uploadStoryboardFile(
    planId: number,
    shotId: number,
    file: File,
  ): Promise<string> {
    const form = new FormData();
    form.append('file', file);
    const { data } = await baseInstanceV1.post<StoryboardResponse>(
      API_URL.shotPlans.storyboardUpload(planId, shotId),
      form,
    );
    return data.storyboardUrl;
  },
};
