import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { Pagination } from '../Pagination';

describe('Pagination', () => {
  test('renders nothing for a single page', () => {
    const { container } = render(
      <Pagination page={1} pageCount={1} total={5} onPageChange={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
  });

  test('reports server totals and disables out-of-range navigation', () => {
    render(
      <Pagination page={1} pageCount={3} total={30} label="vaults" onPageChange={vi.fn()} />,
    );

    expect(screen.getByText('30 vaults found.')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Go to previous vaults page' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Go to next vaults page' }),
    ).toBeEnabled();
    expect(screen.getByRole('navigation', { name: 'vaults pagination' })).toBeInTheDocument();
  });

  test('emits the adjacent page index on click', async () => {
    const onPageChange = vi.fn();
    render(
      <Pagination page={2} pageCount={4} total={44} label="vaults" onPageChange={onPageChange} />,
    );

    await userEvent.click(
      screen.getByRole('button', { name: 'Go to previous vaults page' }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Go to next vaults page' }),
    );

    expect(onPageChange).toHaveBeenNthCalledWith(1, 1);
    expect(onPageChange).toHaveBeenNthCalledWith(2, 3);
  });

  test('disables next on the final page', () => {
    render(
      <Pagination page={3} pageCount={3} total={30} label="vaults" onPageChange={vi.fn()} />,
    );
    expect(
      screen.getByRole('button', { name: 'Go to next vaults page' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Go to previous vaults page' }),
    ).toBeEnabled();
  });
});
