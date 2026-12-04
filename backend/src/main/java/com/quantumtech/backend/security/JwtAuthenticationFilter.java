package com.quantumtech.backend.security;

import com.quantumtech.backend.model.AdminUser;
import com.quantumtech.backend.repository.AdminUserRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {
    private final JwtService jwtService;
    private final AdminUserRepository admins;

    public JwtAuthenticationFilter(JwtService jwtService, AdminUserRepository admins) {
        this.jwtService = jwtService;
        this.admins = admins;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            String token = header.substring(7);
            if (!jwtService.isValid(token)) {
                response.sendError(HttpServletResponse.SC_UNAUTHORIZED, "Invalid or expired token");
                return;
            }
            String email = jwtService.extractEmail(token);
            String role = jwtService.extractRole(token);
            if (!"ADMIN".equals(role) && !"CUSTOMER".equals(role)) {
                response.sendError(HttpServletResponse.SC_UNAUTHORIZED, "Invalid token role");
                return;
            }
            String sessionId = jwtService.extractSessionId(token);
            if ("ADMIN".equals(role) && sessionId != null) {
                boolean activeSession = admins.findByEmailIgnoreCase(email)
                        .map(AdminUser::getSessions)
                        .filter(sessions -> sessions != null)
                        .stream()
                        .flatMap(java.util.Collection::stream)
                        .anyMatch(session -> sessionId.equals(session.getId())
                                && session.getExpiresAt() != null
                                && session.getExpiresAt().isAfter(java.time.Instant.now()));
                if (!activeSession) {
                    response.sendError(HttpServletResponse.SC_UNAUTHORIZED, "Administrator session was revoked");
                    return;
                }
            }
            var auth = new UsernamePasswordAuthenticationToken(
                    email, null, List.of(new SimpleGrantedAuthority("ROLE_" + role)));
            SecurityContextHolder.getContext().setAuthentication(auth);
        }
        filterChain.doFilter(request, response);
    }
}
