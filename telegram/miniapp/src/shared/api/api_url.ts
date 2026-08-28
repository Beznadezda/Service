export const API_URL = {
  shotPlans: {
    list: '/shot-plans',
    create: '/shot-plans',
    byId: (id: number) => `/shot-plans/${id}`,
    shots: (id: number) => `/shot-plans/${id}/shots`,
    shot: (id: number, shotId: number) => `/shot-plans/${id}/shots/${shotId}`,
    reorder: (id: number) => `/shot-plans/${id}/shots/reorder`,
    storyboardUpload: (id: number, shotId: number) =>
      `/shot-plans/${id}/shots/${shotId}/storyboard`,
    storyboardPresign: (id: number, shotId: number) =>
      `/shot-plans/${id}/shots/${shotId}/storyboard/presign`,
    storyboardConfirm: (id: number, shotId: number) =>
      `/shot-plans/${id}/shots/${shotId}/storyboard/confirm`,
  },
};
