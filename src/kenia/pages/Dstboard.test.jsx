import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import Dstboard from './Dstboard';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  from: () => ({ select: () => ({ eq: () => ({ order: async () => ({ data: [], error: null }) }) }) }),
} }));
vi.mock('@/kenia/lib/edgeFunctions', () => ({ invokeEdgeFunction: vi.fn() }));
vi.mock('@/kenia/components/AreaAvatar', () => ({ default: () => null }));
vi.mock('@/kenia/pages/CompetitorAnalysis', () => ({ default: () => null }));
vi.mock('@/kenia/pages/SiteImagesView', () => ({ default: () => null }));

const key = 'dstboard:processes.v1';
const process = (id, name) => ({ id, client_name: name, case_type: 'Cível', stage: 'novo_lead', checks: {} });
beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); });

describe('Carregamento dos processos do painel', () => {
  it('preserva os processos salvos durante a primeira abertura', () => {
    const saved = [process('p1', 'Cliente existente')];
    localStorage.setItem(key, JSON.stringify(saved));
    render(<Dstboard />);
    expect(JSON.parse(localStorage.getItem(key))).toEqual(saved);
    expect(screen.getByTestId('process-item-p1')).toBeTruthy();
  });

  it('seleciona um processo disponível ao atualizar após a troca dos dados', () => {
    localStorage.setItem(key, JSON.stringify([process('p1', 'Primeiro cliente')]));
    render(<Dstboard />);
    localStorage.setItem(key, JSON.stringify([process('p2', 'Segundo cliente')]));
    fireEvent.click(screen.getByTestId('refresh-btn'));
    expect(screen.getByTestId('process-item-p2').className).toContain('bg-gold-50');
    expect(screen.queryByTestId('process-item-p1')).toBeNull();
  });
});
