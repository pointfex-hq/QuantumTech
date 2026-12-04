package com.quantumtech.backend.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import com.quantumtech.backend.model.Review;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class MailService {
    private static final Logger log = LoggerFactory.getLogger(MailService.class);

    private final JavaMailSender mailSender;
    private final String resetBaseUrl;
    private final String emailVerificationBaseUrl;
    private final String from;

    public MailService(JavaMailSender mailSender,
                       @Value("${app.reset-base-url}") String resetBaseUrl,
                       @Value("${app.email-verification-base-url:http://localhost:3000/admin/verify-email}")
                       String emailVerificationBaseUrl,
                       @Value("${spring.mail.username:}") String from) {
        this.mailSender = mailSender;
        this.resetBaseUrl = resetBaseUrl;
        this.emailVerificationBaseUrl = emailVerificationBaseUrl;
        this.from = from;
    }

    public boolean sendAdminLoginCode(String recipient, String code) {
        SimpleMailMessage message = new SimpleMailMessage();
        if (!from.isBlank()) message.setFrom(from);
        message.setTo(recipient);
        message.setSubject("QuantumTech administrator sign-in code");
        message.setText("Your administrator sign-in code is " + code
                + ". It expires in 10 minutes. If you did not try to sign in, secure your account.");
        try {
            mailSender.send(message);
            return true;
        } catch (Exception ex) {
            log.error("Failed to send administrator sign-in code", ex);
            return false;
        }
    }

    public boolean sendAdminEmailChangeLink(String recipient, String token) {
        SimpleMailMessage message = new SimpleMailMessage();
        if (!from.isBlank()) message.setFrom(from);
        message.setTo(recipient);
        message.setSubject("Verify your QuantumTech administrator email");
        message.setText("Confirm your new administrator email using this link:\n\n"
                + emailVerificationBaseUrl + "?token=" + token
                + "\n\nThis link expires in 30 minutes. If you did not request this change, ignore this email.");
        try {
            mailSender.send(message);
            return true;
        } catch (Exception ex) {
            log.error("Failed to send administrator email verification", ex);
            return false;
        }
    }

    public void sendNewAdminDeviceAlert(String recipient, String deviceName, String remoteAddress) {
        SimpleMailMessage message = new SimpleMailMessage();
        if (!from.isBlank()) message.setFrom(from);
        message.setTo(recipient);
        message.setSubject("New device signed in to QuantumTech admin");
        message.setText("A new device signed in to your QuantumTech administrator account.\n\n"
                + "Device: " + deviceName + "\n"
                + "Network address: " + remoteAddress + "\n\n"
                + "If this was not you, change your password and sign out other devices.");
        try {
            mailSender.send(message);
        } catch (Exception ex) {
            log.error("Failed to send new administrator device alert", ex);
        }
    }

    public void sendResetLink(String recipient, String token) {
        SimpleMailMessage message = new SimpleMailMessage();
        if (!from.isBlank()) message.setFrom(from);
        message.setTo(recipient);
        message.setSubject("QuantumTech password reset");
        message.setText("Reset your QuantumTech account password using this link:\n\n"
                + resetBaseUrl + "?token=" + token);
        try {
            mailSender.send(message);
        } catch (Exception ex) {
            log.error("Failed to send password reset email", ex);
        }
    }

    public void sendResetOtp(String recipient, String otp) {
        SimpleMailMessage message = new SimpleMailMessage();
        if (!from.isBlank()) message.setFrom(from);
        message.setTo(recipient);
        message.setSubject("QuantumTech password reset code");
        message.setText("Your QuantumTech password reset code is " + otp
                + ". It expires in 10 minutes. If you did not request this, ignore this email.");
        try {
            mailSender.send(message);
        } catch (Exception ex) {
            log.error("Failed to send password reset OTP email", ex);
        }
    }

    public boolean sendOwnerNotification(String recipient, com.quantumtech.backend.model.Order order) {
        SimpleMailMessage message = new SimpleMailMessage();
        if (!from.isBlank()) message.setFrom(from);
        message.setTo(recipient);
        message.setSubject("New QuantumTech order " + order.getOrderNumber());
        message.setText("Order: " + order.getOrderNumber() + "\n"
                + "Items: " + order.getItems().size() + "\n"
                + "Total: " + order.getTotal() + " BDT\n"
                + "Payment: " + order.getPaymentMethod() + "\n"
                + "Customer phone: " + order.getPhone());
        try {
            mailSender.send(message);
            return true;
        } catch (Exception ex) {
            return false;
        }
    }

    public void sendReviewNotification(String recipient, Review review) {
        SimpleMailMessage message = new SimpleMailMessage();
        if (!from.isBlank()) message.setFrom(from);
        message.setTo(recipient);
        message.setSubject("New QuantumTech customer review");
        message.setText("A new customer review has been submitted.\n\n"
                + "Product: " + (review.getProductName() == null ? "QuantumTech product" : review.getProductName()) + "\n"
                + "Rating: " + review.getRating() + "/5\n"
                + "Reviewer: " + review.getReviewerName() + "\n"
                + "Status: " + review.getStatus());
        try {
            mailSender.send(message);
        } catch (Exception ex) {
            log.error("Failed to send customer review notification", ex);
        }
    }
}
