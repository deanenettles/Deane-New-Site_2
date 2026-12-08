<?php
/**
 * SMTP Configuration for PHPMailer
 * 
 * IMPORTANT: Keep this file secure!
 * - Add config.php to .gitignore to prevent committing credentials
 * - Set proper file permissions (chmod 600 config.php)
 */

return [
    // SMTP Server Settings
    'smtp_host'     => 'smtp.example.com',      // e.g., 'smtp.gmail.com', 'mail.occupiedflooring.com'
    'smtp_port'     => 465,                      // 465 for SSL, 587 for TLS
    'smtp_secure'   => 'ssl',                    // 'ssl' or 'tls'
    'smtp_auth'     => true,
    
    // SMTP Credentials
    'smtp_username' => 'your-email@example.com', // Your SMTP username (usually full email)
    'smtp_password' => 'your-password-here',     // Your SMTP password or app-specific password
    
    // Email Settings
    'from_email'    => 'noreply@deanenettles.com',  // Sender email address
    'from_name'     => 'Deane Nettles Associates Website',      // Sender name
    'to_email'      => 'deane@deanenettles.com',      // Where form submissions go
    'to_name'       => 'Deane Nettles Associates',
    
    // Optional: Reply-to is set dynamically from form submission
];
