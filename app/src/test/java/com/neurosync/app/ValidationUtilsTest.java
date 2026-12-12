package com.neurosync.app;

import com.neurosync.app.utils.ValidationUtils;
import org.junit.Test;
import static org.junit.Assert.*;

public class ValidationUtilsTest {

    @Test
    public void validatePassword_enforcesComplexity() {
        assertNotNull(ValidationUtils.validatePassword("short"));
        assertNotNull(ValidationUtils.validatePassword("lowercase1!"));
        assertNotNull(ValidationUtils.validatePassword("NoNumber!!"));
        assertNotNull(ValidationUtils.validatePassword("NoSpecial123"));
        assertNull(ValidationUtils.validatePassword("NeuroSync1!"));
    }

    @Test
    public void validateConfirmPassword_checksMatch() {
        assertNull(ValidationUtils.validateConfirmPassword("NeuroSync1!", "NeuroSync1!"));
        assertNotNull(ValidationUtils.validateConfirmPassword("NeuroSync1!", "Different1!"));
    }

    @Test
    public void friendlyAuthError_explainsEmailRateLimitWithoutClaimingEmailWasSent() {
        String message = ValidationUtils.friendlyAuthError(
                new RuntimeException("email rate limit exceeded"));

        assertTrue(message.contains("may not have been sent"));
        assertTrue(message.contains("custom SMTP"));
    }
}
