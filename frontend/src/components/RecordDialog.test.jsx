// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import RecordDialog from './RecordDialog';

afterEach(cleanup);

describe('RecordDialog', () => {
  it('validates and submits controlled business fields', async () => {
    const onSubmit = vi.fn(async () => {});
    render(<RecordDialog title="Create account" fields={[
      { name: 'name', label: 'Account name', required: true },
      { name: 'status', label: 'Status', type: 'select', required: true, options: [{ value: 'prospect', label: 'prospect' }] },
    ]} onSubmit={onSubmit} onClose={vi.fn()}/>);
    fireEvent.change(screen.getByLabelText(/Account name/), { target: { value: 'Northstar Labs' } });
    fireEvent.change(screen.getByLabelText(/Status/), { target: { value: 'prospect' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ name: 'Northstar Labs', status: 'prospect' }));
  });

  it('keeps the dialog open and announces an API validation failure', async () => {
    const onSubmit = vi.fn(async () => { throw new Error('status is invalid.'); });
    render(<RecordDialog title="Create account" fields={[{ name: 'name', label: 'Account name', required: true }]} onSubmit={onSubmit} onClose={vi.fn()}/>);
    fireEvent.change(screen.getByLabelText(/Account name/), { target: { value: 'Northstar Labs' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect((await screen.findByRole('alert')).textContent).toContain('status is invalid.');
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});
