import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  Card,
  SectionTitle,
  ChartTitle,
  ChartSummary,
} from '../AnalyticsPrimitives';

describe('AnalyticsPrimitives', () => {
  describe('SectionTitle', () => {
    it('renders an h2 heading', () => {
      render(<SectionTitle>Overview</SectionTitle>);

      const heading = screen.getByRole('heading', { level: 2 });
      expect(heading).toBeInTheDocument();
      expect(heading).toHaveTextContent('Overview');
    });
  });

  describe('ChartTitle', () => {
    it('renders an h3 heading', () => {
      render(<ChartTitle>Capital over time</ChartTitle>);

      const heading = screen.getByRole('heading', { level: 3 });
      expect(heading).toBeInTheDocument();
      expect(heading).toHaveTextContent('Capital over time');
    });
  });

  describe('ChartSummary', () => {
    it('exposes its content to screen readers', () => {
      render(<ChartSummary>Total capital grew 12% this month.</ChartSummary>);

      const summary = screen.getByText('Total capital grew 12% this month.');
      expect(summary).toBeInTheDocument();

      // The summary must not be hidden from assistive technology.
      expect(summary.closest('[aria-hidden="true"]')).toBeNull();
    });
  });

  describe('Card', () => {
    it('renders children when unlocked', () => {
      render(
        <Card>
          <p>Unlocked content</p>
        </Card>,
      );

      const content = screen.getByText('Unlocked content');
      expect(content).toBeInTheDocument();
      expect(content.closest('[aria-hidden="true"]')).toBeNull();
    });

    it('is aria-hidden and inert when locked', () => {
      const { container } = render(
        <Card locked>
          <p>Locked content</p>
        </Card>,
      );

      const lockedContent = screen.getByText('Locked content');
      const hiddenRoot = lockedContent.closest('[aria-hidden="true"]');
      expect(hiddenRoot).not.toBeNull();
      expect(hiddenRoot).toHaveAttribute('aria-hidden', 'true');

      // The locked card should be inert so it cannot receive focus or input.
      const inertRoot = container.querySelector('[inert]');
      expect(inertRoot).not.toBeNull();
    });
  });
});