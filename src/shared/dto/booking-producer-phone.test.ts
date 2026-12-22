import { BookingView } from './booking';

// The producer's phone on the talent's own booking read: optional (older
// servers and the producer's reads leave it out) and nullable (not booked,
// blocked, or no phone on the account).
describe('BookingView.producerPhone', () => {
  test('is optional and nullable', () => {
    expect(BookingView.shape.producerPhone.safeParse(undefined).success).toBe(true);
    expect(BookingView.shape.producerPhone.safeParse(null).success).toBe(true);
    expect(BookingView.shape.producerPhone.safeParse('+201001234567').success).toBe(true);
  });

  test('is not sent with another type', () => {
    expect(BookingView.shape.producerPhone.safeParse(201001234567).success).toBe(false);
  });
});
