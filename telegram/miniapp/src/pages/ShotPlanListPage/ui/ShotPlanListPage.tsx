import { Button, Drawer, Stack, TextInput } from '@mantine/core';
import { useStore } from 'app/StoreProvider';
import { parseHHMM } from 'entities/shotPlan';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DataErrorDisplay } from 'shared/ui/DataErrorDisplay';
import { LoaderPage } from 'widgets/LoaderPage';
import { Page } from 'widgets/Page/ui/Page';
import s from './ShotPlanListPage.module.scss';

export const ShotPlanListPage = observer(() => {
  const { shotPlanStore: store } = useStore();
  const navigate = useNavigate();

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [shootDate, setShootDate] = useState('');
  const [dayStart, setDayStart] = useState('08:00');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    store.loadPlans();
  }, [store]);

  const req = store.plansReq;

  const create = async () => {
    if (!title.trim()) return;
    setCreating(true);
    try {
      const id = await store.createPlan({
        title: title.trim(),
        shootDate: shootDate.trim() || null,
        dayStartMin: parseHHMM(dayStart) ?? undefined,
      });
      setCreateOpen(false);
      setTitle('');
      setShootDate('');
      if (id) navigate(`/shot-plans/${id}`);
    } finally {
      setCreating(false);
    }
  };

  const renderList = () => {
    if (!req || req.state === 'pending') return <LoaderPage />;
    if (req.state === 'rejected') {
      return (
        <DataErrorDisplay
          error={req.value as unknown as Error}
          onRetry={() => store.loadPlans()}
        />
      );
    }
    const plans = req.value;
    if (plans.length === 0) {
      return <div className={s.empty}>Пока нет планов. Создайте первый.</div>;
    }
    return (
      <div>
        {plans.map((p) => (
          <button
            key={p.id}
            type="button"
            className={s.planCard}
            onClick={() => navigate(`/shot-plans/${p.id}`)}
          >
            <div className={s.planTitle}>{p.title}</div>
            <div className={s.planMeta}>{p.shootDate || 'без даты'}</div>
          </button>
        ))}
      </div>
    );
  };

  return (
    <Page>
      <div className={s.title}>Шот-планы</div>
      <Button
        className={s.createBtn}
        style={{ background: 'var(--accent-color)', color: '#010101' }}
        onClick={() => setCreateOpen(true)}
      >
        + Новый план
      </Button>

      {renderList()}

      <Drawer
        opened={createOpen}
        onClose={() => setCreateOpen(false)}
        position="bottom"
        size="60%"
        radius="lg"
        title="Новый шот-план"
      >
        <Stack gap="sm" pb="xl">
          <TextInput
            label="Название"
            placeholder="Смена 12, интерьеры"
            value={title}
            onChange={(e) => setTitle(e.currentTarget.value)}
          />
          <TextInput
            label="Дата съёмки"
            placeholder="2026-08-20"
            value={shootDate}
            onChange={(e) => setShootDate(e.currentTarget.value)}
          />
          <TextInput
            label="Начало смены (ЧЧ:ММ)"
            placeholder="08:00"
            value={dayStart}
            onChange={(e) => setDayStart(e.currentTarget.value)}
          />
          <Button
            style={{ background: 'var(--accent-color)', color: '#010101' }}
            loading={creating}
            disabled={!title.trim()}
            onClick={create}
          >
            Создать
          </Button>
        </Stack>
      </Drawer>
    </Page>
  );
});

export default ShotPlanListPage;
