import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import CompetitorAnalysis from './CompetitorAnalysis';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
afterEach(cleanup);
it('preserva concorrentes e análises salvos ao abrir a seção', () => {
  const competitors = [{ id: 'c1', handle: 'escritorio', name: 'Escritório', niche: 'advocacia' }];
  const analysis = { c1: { followers: 100 } };
  localStorage.setItem('dstboard:competitors.v1', JSON.stringify(competitors));
  localStorage.setItem('dstboard:competitor-analysis.v1', JSON.stringify(analysis));
  render(<CompetitorAnalysis />);
  expect(JSON.parse(localStorage.getItem('dstboard:competitors.v1'))).toEqual(competitors);
  expect(JSON.parse(localStorage.getItem('dstboard:competitor-analysis.v1'))).toEqual(analysis);
});
