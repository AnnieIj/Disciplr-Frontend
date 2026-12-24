import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { RangePicker, type RangePickerProps } from '../RangePicker'

function createProps(overrides: Partial<RangePickerProps> = {}): RangePickerProps {
  return {
    period: '30d',
    customFrom: '',
    customTo: '',
    customRangeActive: false,
    dateRangeError: null,
    showComparison: false,
    showMovingAverage: false,
    movingAverageWindow: 7,
    onPeriodSelect: vi.fn(),
    onFromChange: vi.fn(),
    onToChange: vi.fn(),
    onClearRange: vi.fn(),
    onToggleComparison: vi.fn(),
    onToggleMovingAverage: vi.fn(),
    ...overrides,
  }
}

describe('RangePicker', () => {
  it('marks the active preset and selects a clicked preset', () => {
    const props = createProps()
    render(<RangePicker {...props} />)

    expect(screen.getByRole('button', { name: '30d' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: '7d' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )

    fireEvent.click(screen.getByRole('button', { name: '90d' }))
    expect(props.onPeriodSelect).toHaveBeenCalledWith('90d')
  })

  it('passes custom date input values to their callbacks', () => {
    const props = createProps()
    render(<RangePicker {...props} />)

    fireEvent.change(screen.getByLabelText('Custom range start date'), {
      target: { value: '2026-04-01' },
    })
    fireEvent.change(screen.getByLabelText('Custom range end date'), {
      target: { value: '2026-04-30' },
    })

    expect(props.onFromChange).toHaveBeenCalledWith('2026-04-01')
    expect(props.onToChange).toHaveBeenCalledWith('2026-04-30')
  })

  it('renders validation errors and associates them with both date inputs', () => {
    render(
      <RangePicker
        {...createProps({ dateRangeError: 'Enter valid start and end dates.' })}
      />,
    )

    const error = screen.getByRole('alert')
    const from = screen.getByLabelText('Custom range start date')
    const to = screen.getByLabelText('Custom range end date')

    expect(error).toHaveTextContent('Enter valid start and end dates.')
    expect(from).toHaveAttribute('aria-describedby', error.id)
    expect(to).toHaveAttribute('aria-describedby', error.id)
    expect(from).toHaveAttribute('aria-invalid', 'true')
    expect(to).toHaveAttribute('aria-invalid', 'true')
  })

  it('shows and clears an active custom range only when one is active', () => {
    const inactiveProps = createProps({
      customFrom: '2026-04-01',
      customTo: '2026-04-30',
    })
    const { rerender } = render(<RangePicker {...inactiveProps} />)
    expect(
      screen.queryByRole('button', { name: 'Clear custom date range' }),
    ).not.toBeInTheDocument()

    const activeProps = createProps({
      customFrom: '2026-04-01',
      customTo: '2026-04-30',
      customRangeActive: true,
    })
    rerender(<RangePicker {...activeProps} />)

    const clearButton = screen.getByRole('button', {
      name: 'Clear custom date range',
    })
    expect(clearButton).toBeEnabled()
    fireEvent.click(clearButton)
    expect(activeProps.onClearRange).toHaveBeenCalledOnce()
  })

  it('reflects and toggles comparison and moving-average settings', () => {
    const props = createProps({
      showComparison: true,
      showMovingAverage: false,
      movingAverageWindow: 14,
    })
    render(<RangePicker {...props} />)

    const comparison = screen.getByRole('button', { name: /Compare Periods/ })
    const movingAverage = screen.getByRole('button', { name: /Moving Avg/ })

    expect(comparison).toHaveAttribute('aria-pressed', 'true')
    expect(comparison).toHaveClass('active')
    expect(movingAverage).toHaveAttribute('aria-pressed', 'false')
    expect(movingAverage).toHaveAttribute(
      'title',
      'Toggle 14-point moving average overlay on Success Rate chart',
    )

    fireEvent.click(comparison)
    fireEvent.click(movingAverage)
    expect(props.onToggleComparison).toHaveBeenCalledOnce()
    expect(props.onToggleMovingAverage).toHaveBeenCalledOnce()
  })
})
