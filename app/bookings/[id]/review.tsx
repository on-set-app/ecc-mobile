import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  Button,
  Input,
  KeyboardAvoider,
  KeyboardScrollView,
  RatingInput,
  Notice,
  NativeHeader,
  Section,
  useToast,
  useScrollUnderNavBar,
} from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { isBookingClosedError } from '@/src/lib/booking-error-codes';
import { RATING_ERROR_CODES, submitRating } from '@/src/lib/rating-client';
import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { DetailShell } from '@/src/screens/detail/DetailShell';
import { RATING_COMMENT_MAX_LENGTH, RATING_MIN_SCORE } from '@/src/shared/dto/rating';

// =============================================================================
// Review your experience — the talent's double-blind rating of a completed
// booking (POST /v1/bookings/:id/ratings), pushed from the booking. As the
// design draws it: the rating (the star row stands in for its select), an
// optional review, Submit review, and the amber note on what a review is
// about. Sent, or already sent: back to the
// booking, which re-reads its ratings.
// =============================================================================

function ReviewScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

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

  const underNavBar = useScrollUnderNavBar();
  return (
    <DetailShell underNavBar>
      <KeyboardAvoider>
        <KeyboardScrollView
          {...underNavBar}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: space[4],
            paddingTop: space[2],
            paddingBottom: space[10],
            gap: space[4],
          }}
        >
          <NativeHeader title={t('review.title')} backFallback="/my-applications" />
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

          <Button
            label={t('review.submit')}
            variant="primary"
            size="lg"
            fullWidth
            loading={busy}
            disabled={busy || score < RATING_MIN_SCORE}
            onPress={() => void onSubmit()}
          />

          {/* The closing note, after the button (the design's order). */}
          <Notice message={t('review.note')} />
        </KeyboardScrollView>
      </KeyboardAvoider>
    </DetailShell>
  );
}

export default withTalentRoute(ReviewScreen);
