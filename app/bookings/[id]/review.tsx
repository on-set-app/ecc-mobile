import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';

import {
  Button,
  Input,
  RatingInput,
  ScreenHeader,
  Section,
  Surface,
  Text,
  useToast,
} from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { isolate } from '@/src/lib/bidi';
import { getMyBooking } from '@/src/lib/booking-client';
import { isBookingClosedError } from '@/src/lib/booking-error-codes';
import { RATING_ERROR_CODES, submitRating } from '@/src/lib/rating-client';
import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { DetailShell } from '@/src/screens/detail/DetailShell';
import type { BookingView } from '@/src/shared/dto/booking';
import { RATING_COMMENT_MAX_LENGTH, RATING_MIN_SCORE } from '@/src/shared/dto/rating';

// =============================================================================
// Review your experience — the talent's double-blind rating of a completed
// booking (POST /v1/bookings/:id/ratings), pushed from the booking. The
// shoot it is for, the stars, an optional comment, the line on what a
// review is about, and Submit review. Sent, or already sent: back to the
// booking, which re-reads its ratings.
// =============================================================================

function ReviewScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [booking, setBooking] = useState<BookingView | null>(null);
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  // Only for the line naming the shoot; the form works without it.
  useEffect(() => {
    let live = true;
    getMyBooking(id)
      .then((read) => {
        if (live) setBooking(read);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [id]);

  const goBack = () => safeBack(router, '/my-applications');

  const onSubmit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await submitRating(id, { score, comment: comment.trim() || undefined });
      toast.showSuccess(t('rating.submitted'));
      goBack();
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      if (code === RATING_ERROR_CODES.ALREADY_EXISTS) {
        // Not a fault: the booking shows the rating already given.
        toast.showWarning(t('rating.alreadyRated'));
        goBack();
      } else if (code === RATING_ERROR_CODES.NOT_ELIGIBLE) {
        toast.showWarning(t('rating.notEligible'));
      } else {
        // A block that closed the booking reads as "This booking is closed.",
        // and the booking, re-read, takes no rating any more.
        toast.showServerError(apiErrorCopy(err, t, { fallbackKey: 'rating.errors.submitFailed' }));
        if (isBookingClosedError(err)) goBack();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <DetailShell>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: space[4],
            paddingTop: space[2],
            paddingBottom: space[10],
            gap: space[4],
          }}
        >
          <ScreenHeader title={t('review.title')} onBack={goBack} />
          {booking?.role ? (
            <Surface padding={4} style={{ gap: space[1] }}>
              <Text variant="title3" uiDirection>
                {`${isolate(booking.role.title)} · ${isolate(booking.role.projectTitle)}`}
              </Text>
              {booking.producer ? (
                <Text variant="callout" tone="secondary" uiDirection>
                  {booking.producer.companyName}
                </Text>
              ) : null}
            </Surface>
          ) : null}

          <Section title={t('review.rating')}>
            <RatingInput value={score} onChange={setScore} disabled={busy} />
          </Section>

          <Section title={t('review.yourReview')}>
            <Input
              value={comment}
              onChangeText={setComment}
              placeholder={t('rating.commentPlaceholder')}
              accessibilityLabel={t('review.yourReview')}
              multiline
              numberOfLines={4}
              maxLength={RATING_COMMENT_MAX_LENGTH}
              textAlignVertical="top"
            />
          </Section>

          <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[1] }}>
            {t('review.note')}
          </Text>

          <Button
            label={t('review.submit')}
            variant="primary"
            size="lg"
            fullWidth
            loading={busy}
            disabled={busy || score < RATING_MIN_SCORE}
            onPress={() => void onSubmit()}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </DetailShell>
  );
}

export default withTalentRoute(ReviewScreen);
