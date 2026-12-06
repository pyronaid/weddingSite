import { act, renderHook } from '@testing-library/react';
import { AUTOSAVE_DELAY_MS, useAutosave } from './useAutosave';

/** A save the test resolves by hand, to look at what happens in between. */
function manualSave() {
  const calls: { text: string; resolve: (ok: boolean) => void }[] = [];
  const save = vi.fn(
    (text: string) =>
      new Promise<boolean>((resolve) => {
        calls.push({ text, resolve });
      }),
  );
  return { save, calls };
}

/** Lets the queued promises run (fake timers do not stop microtasks). */
const settle = () => act(async () => {});

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('useAutosave', () => {
  it('saves once the typing stops, not at every key', async () => {
    const save = vi.fn(async () => true);
    const { result } = renderHook(({ saved }) => useAutosave(saved, save), { initialProps: { saved: 'Rome' } });
    for (const value of ['Rom', 'Ro', 'Rio']) act(() => result.current.onChange(value));
    expect(result.current.value).toBe('Rio');
    expect(result.current.status).toBe('pending');
    act(() => vi.advanceTimersByTime(AUTOSAVE_DELAY_MS - 1));
    expect(save).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    await settle();
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith('Rio');
    expect(result.current.status).toBe('saved');
  });

  it('saves at once when the field is left, trimmed', async () => {
    const save = vi.fn(async () => true);
    const { result } = renderHook(() => useAutosave('Rome', save));
    act(() => result.current.onChange('  Paris  '));
    act(() => result.current.onBlur());
    await settle();
    expect(save).toHaveBeenCalledWith('Paris');
    // The timer of the typing does not save it a second time.
    act(() => vi.advanceTimersByTime(AUTOSAVE_DELAY_MS * 2));
    await settle();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('never saves an empty text, nor the text already saved', async () => {
    const save = vi.fn(async () => true);
    const { result } = renderHook(() => useAutosave('Rome', save));
    act(() => result.current.onChange('   '));
    expect(result.current.status).toBe('empty');
    act(() => vi.advanceTimersByTime(AUTOSAVE_DELAY_MS));
    await settle();
    expect(result.current.status).toBe('empty');
    // Back to what was saved: nothing to send.
    act(() => result.current.onChange('Rome '));
    act(() => vi.advanceTimersByTime(AUTOSAVE_DELAY_MS));
    await settle();
    expect(save).not.toHaveBeenCalled();
    expect(result.current.status).toBe('idle');
    expect(result.current.value).toBe('Rome');
  });

  it('saves an empty text when it is a value too (allowEmpty)', async () => {
    const save = vi.fn(async () => true);
    const { result } = renderHook(() => useAutosave('A hint', save, { allowEmpty: true }));
    act(() => result.current.onChange('  '));
    expect(result.current.status).toBe('pending');
    act(() => result.current.onBlur());
    await settle();
    expect(save).toHaveBeenCalledWith('');
  });

  it('saves one at a time, in order: what is typed during a save is saved next', async () => {
    const { save, calls } = manualSave();
    const { result, rerender } = renderHook(({ saved }) => useAutosave(saved, save), {
      initialProps: { saved: 'A' },
    });
    act(() => result.current.onChange('AB'));
    act(() => vi.advanceTimersByTime(AUTOSAVE_DELAY_MS));
    await settle();
    expect(result.current.status).toBe('saving');
    // More typing while the first save is on its way.
    act(() => result.current.onChange('ABC'));
    act(() => vi.advanceTimersByTime(AUTOSAVE_DELAY_MS));
    await settle();
    expect(calls.map((call) => call.text)).toEqual(['AB']);
    // The first save answers: the newer text stays shown, and goes next.
    await act(async () => calls[0].resolve(true));
    rerender({ saved: 'AB' });
    expect(result.current.value).toBe('ABC');
    await settle();
    expect(calls.map((call) => call.text)).toEqual(['AB', 'ABC']);
    await act(async () => calls[1].resolve(true));
    rerender({ saved: 'ABC' });
    expect(result.current.status).toBe('saved');
    expect(result.current.value).toBe('ABC');
  });

  it('keeps the text when the save fails, and tries again at the next change', async () => {
    const save = vi.fn(async () => false);
    const { result } = renderHook(() => useAutosave('Rome', save));
    act(() => result.current.onChange('Paris'));
    act(() => result.current.onBlur());
    await settle();
    expect(result.current.status).toBe('error');
    expect(result.current.value).toBe('Paris');
    save.mockResolvedValue(true);
    act(() => result.current.onChange('Paris!'));
    act(() => result.current.onBlur());
    await settle();
    expect(save).toHaveBeenLastCalledWith('Paris!');
    expect(result.current.status).toBe('saved');
  });

  it('saves a change still waiting when the field goes away', async () => {
    const save = vi.fn(async () => true);
    const { result, unmount } = renderHook(() => useAutosave('Rome', save));
    act(() => result.current.onChange('Venice'));
    unmount();
    await settle();
    expect(save).toHaveBeenCalledWith('Venice');
  });
});
