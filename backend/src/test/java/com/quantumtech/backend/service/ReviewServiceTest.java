package com.quantumtech.backend.service;

import com.quantumtech.backend.dto.ReviewRequest;
import com.quantumtech.backend.exception.ApiException;
import com.quantumtech.backend.model.Product;
import com.quantumtech.backend.model.Review;
import com.quantumtech.backend.model.StoreSettings;
import com.quantumtech.backend.repository.OrderRepository;
import com.quantumtech.backend.repository.ProductRepository;
import com.quantumtech.backend.repository.ReviewRepository;
import com.quantumtech.backend.repository.SettingsRepository;
import com.quantumtech.backend.dto.ReviewReplyRequest;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.ArrayList;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class ReviewServiceTest {
    private ReviewService service(ReviewRepository reviews, ProductRepository products,
                                  SettingsRepository settings) {
        return new ReviewService(reviews, mock(OrderRepository.class), products,
                settings, mock(NotificationService.class));
    }

    @Test
    void createsReviewAsPending() {
        ReviewRepository reviews = mock(ReviewRepository.class);
        ProductRepository products = mock(ProductRepository.class);
        SettingsRepository settings = mock(SettingsRepository.class);
        when(products.findById("prod-1")).thenReturn(Optional.of(new Product()));
        when(reviews.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        var result = service(reviews, products, settings).add(new ReviewRequest(
                "prod-1", "Test Product", "Tanzir Ahmed", null, null,
                5, "Excellent product", "This product works very well.", null));

        assertEquals("Pending", result.getStatus());
        assertFalse(result.isVerifiedPurchase());
    }

    @Test
    void rejectsUnknownProduct() {
        ReviewRepository reviews = mock(ReviewRepository.class);
        ProductRepository products = mock(ProductRepository.class);
        when(products.findById("missing")).thenReturn(Optional.empty());

        ReviewService service = service(reviews, products, mock(SettingsRepository.class));
        assertThrows(ApiException.class, () -> service.add(new ReviewRequest(
                "missing", null, "Tanzir Ahmed", null, null,
                5, "Excellent product", "This product works very well.", List.of())));
    }

    @Test
    void enforcesVerifiedPurchaseSetting() {
        ReviewRepository reviews = mock(ReviewRepository.class);
        ProductRepository products = mock(ProductRepository.class);
        SettingsRepository settings = mock(SettingsRepository.class);
        StoreSettings reviewSettings = new StoreSettings();
        reviewSettings.setReviewVerifiedPurchaseRequired(true);
        when(settings.findById("store")).thenReturn(Optional.of(reviewSettings));
        when(products.findById("prod-1")).thenReturn(Optional.of(new Product()));

        assertThrows(ApiException.class, () -> service(reviews, products, settings).add(new ReviewRequest(
                "prod-1", "Test Product", "Tanzir Ahmed", null, null,
                5, "Excellent product", "This product works very well.", null)));
        verify(reviews, never()).save(any());
    }

    @Test
    void autoApprovesAndUpdatesProductRatingWhenApprovalIsDisabled() {
        ReviewRepository reviews = mock(ReviewRepository.class);
        ProductRepository products = mock(ProductRepository.class);
        SettingsRepository settings = mock(SettingsRepository.class);
        StoreSettings reviewSettings = new StoreSettings();
        reviewSettings.setReviewApprovalRequired(false);
        Product product = new Product();
        when(settings.findById("store")).thenReturn(Optional.of(reviewSettings));
        when(products.findById("prod-1")).thenReturn(Optional.of(product));
        List<Review> persistedReviews = new ArrayList<>();
        when(reviews.save(any())).thenAnswer(invocation -> {
            Review saved = invocation.getArgument(0);
            persistedReviews.add(saved);
            return saved;
        });
        when(reviews.findAll()).thenAnswer(invocation -> persistedReviews);

        Review result = service(reviews, products, settings).add(new ReviewRequest(
                "prod-1", "Test Product", "Tanzir Ahmed", null, null,
                4, "Excellent product", "This product works very well.", null));

        assertEquals("Approved", result.getStatus());
        verify(products).save(argThat(savedProduct ->
                savedProduct.getRating() == 4.0 && savedProduct.getReviewsCount() == 1));
    }

    @Test
    void sendsOwnerNotificationWhenReviewAlertsAreEnabled() {
        ReviewRepository reviews = mock(ReviewRepository.class);
        ProductRepository products = mock(ProductRepository.class);
        SettingsRepository settings = mock(SettingsRepository.class);
        NotificationService notifications = mock(NotificationService.class);
        StoreSettings reviewSettings = new StoreSettings();
        reviewSettings.setReviewEmailAlerts(true);
        when(settings.findById("store")).thenReturn(Optional.of(reviewSettings));
        when(products.findById("prod-1")).thenReturn(Optional.of(new Product()));
        when(reviews.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        ReviewService service = new ReviewService(reviews, mock(OrderRepository.class),
                products, settings, notifications);

        service.add(new ReviewRequest(
                "prod-1", "Test Product", "Tanzir Ahmed", null, null,
                5, "Excellent product", "This product works very well.", null));

        verify(notifications).notifyOwnerAboutReview(any(Review.class));
    }

    @Test
    void savesAdminReplyAndModeratorMetadata() {
        ReviewRepository reviews = mock(ReviewRepository.class);
        Review review = new Review();
        review.setId("review-1");
        when(reviews.findById("review-1")).thenReturn(Optional.of(review));
        when(reviews.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        Review result = service(reviews, mock(ProductRepository.class), mock(SettingsRepository.class))
                .reply("review-1", new ReviewReplyRequest("  Thank you for your feedback.  "), "admin@example.com");

        assertEquals("Thank you for your feedback.", result.getAdminReply());
        assertEquals("admin@example.com", result.getRepliedBy());
        assertNotNull(result.getRepliedAt());
    }
}
