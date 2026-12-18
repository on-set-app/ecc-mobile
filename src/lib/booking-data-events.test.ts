import { notifyBookingDataChanged, subscribeBookingDataChanged } from './booking-data-events';

describe('booking data events', () => {
  it('tells every listener, and stops after unsubscribing', () => {
    const first = jest.fn();
    const second = jest.fn();
    const stopFirst = subscribeBookingDataChanged(first);
    const stopSecond = subscribeBookingDataChanged(second);
    notifyBookingDataChanged();
    stopFirst();
    notifyBookingDataChanged();
    stopSecond();
    notifyBookingDataChanged();
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(2);
  });

  it('keeps going when one listener throws', () => {
    const after = jest.fn();
    const stopBad = subscribeBookingDataChanged(() => {
      throw new Error('boom');
    });
    const stopAfter = subscribeBookingDataChanged(after);
    expect(() => notifyBookingDataChanged()).not.toThrow();
    expect(after).toHaveBeenCalledTimes(1);
    stopBad();
    stopAfter();
  });
});
