// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import GlobalSearch from './GlobalSearch';
import { dataSource } from '../data/dataSource';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function renderSearch() {
  return render(<MemoryRouter initialEntries={['/']}><Routes>
    <Route path="*" element={<GlobalSearch/>}/>
    <Route path="/accounts/:id" element={<h1>Account destination</h1>}/>
    <Route path="/contacts/:id" element={<h1>Contact destination</h1>}/>
    <Route path="/tasks/:id" element={<h1>Task destination</h1>}/>
  </Routes></MemoryRouter>);
}

describe('GlobalSearch', () => {
  it.each([
    [{ type: 'account', id: 'account-1', title: 'Northstar Labs', subtitle: 'Technology' }, 'Account destination'],
    [{ type: 'contact', id: 'contact-1', title: 'Ada Lovelace', subtitle: 'Director' }, 'Contact destination'],
    [{ type: 'task', id: 'task-1', title: 'Review Northstar plan', subtitle: 'open' }, 'Task destination'],
  ])('searches and supports keyboard navigation to the $0.type result', async (item, destination) => {
    const getSearch = vi.spyOn(dataSource, 'getSearch').mockResolvedValue({ items: [
      item,
    ], total: 1 });
    renderSearch();
    const input = screen.getByRole('searchbox', { name: 'Search accounts, contacts, and tasks' });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'N' } });
    expect(getSearch).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: 'No' } });

    const result = await screen.findByRole('option', { name: new RegExp(item.title) });
    expect(getSearch).toHaveBeenCalledWith({ q: 'No' });
    expect(result.getAttribute('href')).toBe(item.type === 'account' ? `/accounts/${item.id}` : item.type === 'contact' ? `/contacts/${item.id}` : `/tasks/${item.id}`);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(await screen.findByRole('heading', { name: destination })).toBeTruthy();
  });

  it('reports empty results', async () => {
    const getSearch = vi.spyOn(dataSource, 'getSearch').mockResolvedValue({ items: [], total: 0 });
    renderSearch();
    const input = screen.getByRole('searchbox', { name: 'Search accounts, contacts, and tasks' });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'zz' } });
    await waitFor(() => expect(getSearch).toHaveBeenCalledOnce());
    expect(await screen.findByText('No matching active records.')).toBeTruthy();
  });
});
