package com.quantumtech.backend.controller;

import com.quantumtech.backend.dto.CreateOrderRequest;
import com.quantumtech.backend.dto.OrderDeliveryRequest;
import com.quantumtech.backend.dto.OrderInternalNoteRequest;
import com.quantumtech.backend.dto.OrderPublicResponse;
import com.quantumtech.backend.dto.OrderStatusRequest;
import com.quantumtech.backend.dto.PaymentStatusRequest;
import com.quantumtech.backend.model.Order;
import com.quantumtech.backend.model.StoreSettings;
import com.quantumtech.backend.exception.ApiException;
import com.quantumtech.backend.service.AdminCustomerService;
import com.quantumtech.backend.service.CustomerAccountService;
import com.quantumtech.backend.service.OrderService;
import com.quantumtech.backend.service.PaymentService;
import com.quantumtech.backend.repository.SettingsRepository;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class OrderController {
    private final OrderService orders;
    private final PaymentService payments;
    private final CustomerAccountService customerAccounts;
    private final AdminCustomerService adminCustomers;
    private final SettingsRepository storeSettings;

    public OrderController(OrderService orders, PaymentService payments,
                           CustomerAccountService customerAccounts, AdminCustomerService adminCustomers,
                           SettingsRepository storeSettings) {
        this.orders = orders;
        this.payments = payments;
        this.customerAccounts = customerAccounts;
        this.adminCustomers = adminCustomers;
        this.storeSettings = storeSettings;
    }

    /** Guest checkout. Returns the order confirmation (201). Repeating the same idempotency key returns the same order. */
    @PostMapping("/orders")
    @ResponseStatus(HttpStatus.CREATED)
    public OrderPublicResponse create(@Valid @RequestBody CreateOrderRequest request,
                                      @RequestHeader(value = "X-Idempotency-Key", required = false) String key,
                                      Authentication authentication) {
        StoreSettings currentSettings = storeSettings.findById("store").orElseGet(StoreSettings::new);
        if (!currentSettings.isStoreOpen() || currentSettings.isMaintenanceMode()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Checkout is temporarily unavailable");
        }
        String customerId = authentication != null && authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .anyMatch("ROLE_CUSTOMER"::equals)
                ? customerAccounts.customerIdForEmail(authentication.getName()) : null;
        if (customerId == null && !currentSettings.isGuestCheckoutEnabled()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Sign in to place an order");
        }
        return OrderPublicResponse.from(orders.create(request, key, customerId));
    }

    /** Public tracking by order number + checkout phone. Rate limited per client IP. */
    @GetMapping("/orders/track")
    public OrderPublicResponse track(@RequestParam String orderNumber,
                                     @RequestParam String phone,
                                     HttpServletRequest request) {
        return OrderPublicResponse.from(orders.track(orderNumber, phone, request.getRemoteAddr()));
    }

    @GetMapping("/admin/orders")
    public List<Order> list(@RequestParam(required = false) String status,
                            @RequestParam(required = false) String paymentMethod,
                            @RequestParam(required = false) String paymentStatus,
                            @RequestParam(required = false) String search) {
        return orders.list(status, paymentMethod, paymentStatus, search);
    }

    @GetMapping("/admin/orders/{id}")
    public Order get(@PathVariable String id) {
        return orders.getById(id);
    }

    @PatchMapping("/admin/orders/{id}/status")
    public Order updateStatus(@PathVariable String id,
                              @Valid @RequestBody OrderStatusRequest request) {
        return orders.updateStatus(id, request);
    }

    @PatchMapping("/admin/orders/{id}/delivery")
    public Order updateDelivery(@PathVariable String id,
                                @Valid @RequestBody OrderDeliveryRequest request) {
        return orders.updateDelivery(id, request);
    }

    @PatchMapping("/admin/orders/{id}/internal-note")
    public Order updateInternalNote(@PathVariable String id,
                                    @Valid @RequestBody OrderInternalNoteRequest request) {
        return orders.updateInternalNote(id, request);
    }

    @PatchMapping("/admin/orders/{id}/payment")
    public Order verifyPayment(@PathVariable String id,
                               @Valid @RequestBody PaymentStatusRequest request) {
        return payments.updatePaymentStatus(id, request);
    }

    @GetMapping("/admin/dashboard")
    public Map<String, Object> dashboard() {
        Map<String, Object> dashboard = new HashMap<>(orders.dashboard());
        dashboard.put("totalCustomers", adminCustomers.countCustomers());
        return dashboard;
    }
}
