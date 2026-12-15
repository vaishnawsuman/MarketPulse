// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import AccountBrief from './AccountBrief';
import { dataSource } from '../data/dataSource';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('AccountBrief', () => {
  it('discloses provider transmission and requires consent for each generation', async () => {
    const status = vi.spyOn(dataSource, 'getAiBriefStatus').mockResolvedValue({ available: true });
    const generate = vi.spyOn(dataSource, 'generateAccountBrief').mockResolvedValue({
      summary: 'Northstar is a prospect.', evidence: [{ claim: 'Status is prospect.', source: 'account.status', activityIndex: null }], suggestions: ['Review next steps.'],
    });
    render(<AccountBrief account={{ id: 'account-1' }}/>);
    expect(await screen.findByText(/sends the Account name, industry, company size/)).toBeTruthy();
    const button = screen.getByRole('button', { name: 'Generate account brief' });
    expect(button.disabled).toBe(true);
    expect(generate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    expect(await screen.findByText('Northstar is a prospect.')).toBeTruthy();
    expect(screen.getByText(/AI-generated content/)).toBeTruthy();
    expect(generate).toHaveBeenCalledOnce();
    expect(generate).toHaveBeenCalledWith('account-1');
    expect(status).toHaveBeenCalledOnce();
  });

  it('shows an unavailable state when the server keeps provider requests disabled', async () => {
    vi.spyOn(dataSource, 'getAiBriefStatus').mockResolvedValue({ available: false });
    const generate = vi.spyOn(dataSource, 'generateAccountBrief');
    render(<AccountBrief account={{ id: 'account-1' }}/>);
    expect(await screen.findByText('AI briefs are not enabled on this server.')).toBeTruthy();
    expect(generate).not.toHaveBeenCalled();
  });

  it('shows a distinct retryable status error when availability cannot be fetched', async () => {
    vi.spyOn(dataSource, 'getAiBriefStatus').mockRejectedValue(new Error('network detail'));
    const generate = vi.spyOn(dataSource, 'generateAccountBrief');
    render(<AccountBrief account={{ id: 'account-1' }}/>);

    expect((await screen.findByRole('alert')).textContent).toContain('AI availability could not be checked');
    expect(screen.queryByText('AI briefs are not enabled on this server.')).toBeNull();
    expect(screen.getByRole('button', { name: 'Retry status check' })).toBeTruthy();
    expect(generate).not.toHaveBeenCalled();
  });

  it('retries a failed status check successfully without generating a brief', async () => {
    const status = vi.spyOn(dataSource, 'getAiBriefStatus')
      .mockRejectedValueOnce(new Error('temporary failure'))
      .mockResolvedValueOnce({ available: true });
    const generate = vi.spyOn(dataSource, 'generateAccountBrief');
    render(<AccountBrief account={{ id: 'account-1' }}/>);

    fireEvent.click(await screen.findByRole('button', { name: 'Retry status check' }));
    expect(await screen.findByText(/Email addresses, phone-like strings/)).toBeTruthy();
    expect(status).toHaveBeenCalledTimes(2);
    expect(generate).not.toHaveBeenCalled();
  });

  it('keeps the status error and retry action when a retry fails', async () => {
    const status = vi.spyOn(dataSource, 'getAiBriefStatus')
      .mockRejectedValueOnce(new Error('temporary failure'))
      .mockRejectedValueOnce(new Error('still unavailable'));
    const generate = vi.spyOn(dataSource, 'generateAccountBrief');
    render(<AccountBrief account={{ id: 'account-1' }}/>);

    fireEvent.click(await screen.findByRole('button', { name: 'Retry status check' }));
    expect((await screen.findByRole('alert')).textContent).toContain('AI availability could not be checked');
    expect(status).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Retry status check' })).toBeTruthy();
    expect(generate).not.toHaveBeenCalled();
  });

  it('shows a safe error if generation fails', async () => {
    vi.spyOn(dataSource, 'getAiBriefStatus').mockResolvedValue({ available: true });
    vi.spyOn(dataSource, 'generateAccountBrief').mockRejectedValue(new Error('AI brief generation timed out. Try again later.'));
    render(<AccountBrief account={{ id: 'account-1' }}/>);
    fireEvent.click(await screen.findByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Generate account brief' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('timed out'));
  });
});
