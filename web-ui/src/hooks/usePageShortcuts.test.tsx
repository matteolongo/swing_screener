import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { usePageShortcuts, type PageShortcuts } from './usePageShortcuts';

function Harness(props: PageShortcuts & { modal?: boolean }) {
  usePageShortcuts(props);
  return (
    <div>
      <input aria-label="field" />
      {props.modal ? <div role="dialog" aria-modal="true" /> : null}
    </div>
  );
}

describe('usePageShortcuts', () => {
  it('maps / and Escape to their handlers', () => {
    const handlers = { onSearch: vi.fn(), onEscape: vi.fn() };
    render(<Harness {...handlers} />);

    fireEvent.keyDown(document.body, { key: '/' });
    fireEvent.keyDown(document.body, { key: 'Escape' });

    expect(handlers.onSearch).toHaveBeenCalledTimes(1);
    expect(handlers.onEscape).toHaveBeenCalledTimes(1);
  });

  it('ignores keys while typing, with modifiers, or when a modal is open', () => {
    const onSearch = vi.fn();
    const onEscape = vi.fn();
    const { getByLabelText, rerender } = render(<Harness onSearch={onSearch} onEscape={onEscape} />);

    fireEvent.keyDown(getByLabelText('field'), { key: '/' });
    fireEvent.keyDown(getByLabelText('field'), { key: 'Escape' });
    fireEvent.keyDown(document.body, { key: '/', ctrlKey: true });
    rerender(<Harness onSearch={onSearch} onEscape={onEscape} modal />);
    fireEvent.keyDown(document.body, { key: 'Escape' });

    expect(onSearch).not.toHaveBeenCalled();
    expect(onEscape).not.toHaveBeenCalled();
  });
});
