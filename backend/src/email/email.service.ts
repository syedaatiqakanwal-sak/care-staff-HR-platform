import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import Imap from 'node-imap';
import { formatDateLongGB } from '../common/format-date';

@Injectable()
export class EmailService {
    private readonly logger = new Logger(EmailService.name);
    private transporter;

    constructor() {
        const host = process.env.SMTP_HOST || 'letscareall.org.uk';
        const port = parseInt(process.env.SMTP_PORT || '465', 10);
        const secure =
            process.env.SMTP_SECURE === 'true' ||
            parseInt(process.env.SMTP_PORT || '465', 10) === 465;
        const user = process.env.SMTP_USER || process.env.EMAIL_USER;
        const passSource = process.env.SMTP_PASS
            ? 'SMTP_PASS'
            : process.env.EMAIL_PASS
              ? 'EMAIL_PASS'
              : 'MISSING';

        this.transporter = nodemailer.createTransport({
            host,
            port,
            secure,
            auth: {
                user,
                pass: process.env.SMTP_PASS || process.env.EMAIL_PASS,
            },
            tls: {
                rejectUnauthorized: false,
                ciphers: 'SSLv3',
            },
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 15000,
        });

        console.log('[EmailService] Transporter config:', {
            host,
            port,
            secure,
            authUser: user,
            authPassSource: passSource,
            authPassSet: Boolean(process.env.SMTP_PASS || process.env.EMAIL_PASS),
            authPassLength: (process.env.SMTP_PASS || process.env.EMAIL_PASS || '').length,
            tls: { rejectUnauthorized: false, ciphers: 'SSLv3' },
            envLoaded: {
                SMTP_HOST: process.env.SMTP_HOST,
                SMTP_PORT: process.env.SMTP_PORT,
                SMTP_SECURE: process.env.SMTP_SECURE,
                SMTP_USER: process.env.SMTP_USER,
                EMAIL_USER: process.env.EMAIL_USER,
            },
        });
    }

    /** Operational mail only (references, reminders, reviews). Never used by sendOtp. */
    private resolveCc(to?: string): string[] | undefined {
        const raw = (process.env.EMAIL_CC || '').trim();
        if (!raw) return undefined;

        const toSet = new Set(
            (to || '')
                .split(',')
                .map((addr) => addr.trim().toLowerCase())
                .filter(Boolean),
        );

        const unique = [
            ...new Set(
                raw
                    .split(',')
                    .map((addr) => addr.trim())
                    .filter(Boolean),
            ),
        ];
        const cc = unique.filter((addr) => !toSet.has(addr.toLowerCase()));
        return cc.length ? cc : undefined;
    }

    private logNodemailerError(context: string, error: any) {
        console.error(`[EmailService] ${context} Nodemailer error:`, {
            message: error?.message,
            name: error?.name,
            code: error?.code,
            command: error?.command,
            response: error?.response,
            responseCode: error?.responseCode,
            errno: error?.errno,
            syscall: error?.syscall,
            address: error?.address,
            port: error?.port,
            stack: error?.stack,
        });
    }

    // Copy sent email to Sent folder via IMAP
    private async saveSentEmail(rawEmail: string): Promise<void> {
        return new Promise((resolve) => {
            try {
                const imap = new Imap({
                    user: process.env.IMAP_USER || process.env.EMAIL_USER || '',
                    password: process.env.IMAP_PASS || process.env.EMAIL_PASS || '',
                    host: process.env.IMAP_HOST || 'mail.letscareall.org.uk',
                    port: parseInt(process.env.IMAP_PORT || '993'),
                    tls: true,
                    tlsOptions: { rejectUnauthorized: false },
                    connTimeout: 10000,
                    authTimeout: 10000,
                });

                imap.once('ready', () => {
                    const sentFolders = ['[Gmail]/Sent Mail', 'Sent', 'Sent Items', 'INBOX.Sent'];
                    let folderIndex = 0;

                    const tryFolder = () => {
                        if (folderIndex >= sentFolders.length) {
                            imap.end();
                            resolve();
                            return;
                        }
                        const folder = sentFolders[folderIndex++];
                        imap.append(
                            Buffer.from(rawEmail),
                            { mailbox: folder, flags: ['\\Seen'] },
                            (err) => {
                                if (err) {
                                    tryFolder();
                                } else {
                                    imap.end();
                                    resolve();
                                }
                            },
                        );
                    };
                    tryFolder();
                });

                imap.once('error', () => {
                    resolve();
                });

                imap.once('end', () => {
                    resolve();
                });

                imap.connect();
            } catch {
                resolve();
            }
        });
    }

    private scheduleSaveToSent(mailOptions: nodemailer.SendMailOptions): void {
        setImmediate(async () => {
            try {
                const msg = await new Promise<string>((resolve, reject) => {
                    const mail = nodemailer.createTransport({ jsonTransport: true });
                    mail.sendMail(mailOptions, (err, inf) => {
                        if (err) reject(err);
                        else resolve(inf.message as string);
                    });
                });
                await this.saveSentEmail(msg);
            } catch {
                // Silent fail
            }
        });
    }

    async sendOtp(to: string, otp: string) {
        const mailOptions = {
            from: `"Lets Care All HR" <${process.env.EMAIL_USER}>`,
            to: to,
            subject: 'Your Password Reset Code',
            html: `
                <div style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
                    <h2 style="color: #00659D;">Password Reset Request</h2>
                    <p>You requested to reset your password. Please use the following code to verify your identity:</p>
                    <div style="background: #f4f4f4; padding: 15px; font-size: 24px; font-weight: bold; text-align: center; letter-spacing: 5px; border-radius: 5px; margin: 20px 0;">
                        ${otp}
                    </div>
                    <p>This code will expire in 15 minutes.</p>
                    <p style="font-size: 12px; color: #777;">If you did not request this, please ignore this email.</p>
                </div>
            `,
        };

        try {
            const info = await this.transporter.sendMail(mailOptions);
            this.scheduleSaveToSent(mailOptions);
            console.log('Message sent: %s', info.messageId);
            return info;
        } catch (error) {
            this.logNodemailerError('sendOtp', error);
            throw new Error('Failed to send email');
        }
    }

    async sendTemporaryPasswordEmail(to: string, fullName: string, password: string) {
        const safeName = escapeHtml(fullName);
        const safePassword = escapeHtml(password);
        const mailOptions = {
            from: `"Lets Care All HR" <${process.env.EMAIL_USER}>`,
            to,
            subject: 'Your Lets Care All password has been reset',
            html: `
                <div style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
                    <h2 style="color: #00659D;">Password reset</h2>
                    <p>Hello ${safeName},</p>
                    <p>An administrator has reset the password for your Lets Care All HR account. Your new temporary password is:</p>
                    <div style="background: #f4f4f4; padding: 15px; font-size: 20px; font-weight: bold; text-align: center; letter-spacing: 1px; border-radius: 5px; margin: 20px 0;">
                        ${safePassword}
                    </div>
                    <p>Sign in with this password and change it immediately.</p>
                    <p style="font-size: 12px; color: #777;">If you did not expect this email, contact HR.</p>
                </div>
            `,
        };

        try {
            const info = await this.transporter.sendMail(mailOptions);
            console.log('Message sent: %s', info.messageId);
            return info;
        } catch (error) {
            this.logNodemailerError('sendTemporaryPasswordEmail', error);
            throw new Error('Failed to send email');
        }
    }

    async sendReferenceEmail(toEmail: string, pdfBuffer: Buffer, referenceType: string) {
        const mailOptions = {
            from: `"Lets Care All" <${process.env.EMAIL_USER || 'references@letscareall.org.uk'}>`,
            to: toEmail,
            cc: this.resolveCc(toEmail),
            subject: 'Reference Request - Lets Care All',
            html: `
                <div style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
                    <h2 style="color: #00659D;">Reference Request</h2>
                    <p>Dear Sir/Madam,</p>
                    <p>Please find attached a reference request form from Lets Care All.</p>
                    <p>We would appreciate your prompt response.</p>
                    <p>Thank you for your cooperation.</p>
                    <br>
                    <p>Best regards,<br>Lets Care All HR Team</p>
                </div>
            `,
            attachments: [
                {
                    filename: `reference-form-${referenceType}.pdf`,
                    content: pdfBuffer,
                },
            ],
        };

        try {
            const info = await this.transporter.sendMail(mailOptions);
            this.scheduleSaveToSent(mailOptions);
            console.log('Reference email sent: %s', info.messageId);
            return info;
        } catch (error) {
            this.logNodemailerError('sendReferenceEmail', error);
            throw new Error('Failed to send reference email');
        }
    }

    async sendReferenceLinkEmail(
        toEmail: string,
        referenceUrl: string,
        candidateName: string,
        referenceType: string,
    ) {
        const referenceTypeLabel = referenceType === 'personal' ? 'Character Reference' : 'Professional Reference';
        const isPersonal = referenceType === 'personal';

        // Professional Reference template (standardized brand styling + colored signature)
        const professionalHtml = `
                <div style="font-family: Arial, sans-serif; padding: 20px; color: #333; max-width: 600px;">
                    <div style="background: linear-gradient(135deg, #139639 0%, #0e7a2d 100%); padding: 20px; text-align: center; margin-bottom: 30px;">
                        <h1 style="color: white; margin: 0; font-size: 24px;">LETS CARE ALL</h1>
                        <p style="color: rgba(255,255,255,0.9); margin: 5px 0 0 0;">${referenceTypeLabel} Request</p>
                    </div>
                    
                    <p>Dear Sir/Madam,</p>
                    
                    <p>You have been listed as a referee for <strong>${candidateName}</strong>, who has applied for a Care Worker (Care Staff) position with Lets Care All Ltd.</p>
                    
                    <p>We would be grateful if you could complete Professional Reference Request Form using the secure link provided below. Your response will be treated in strict confidence and processed in accordance with our Data Protection Policies and the General Data Protection Regulation (GDPR).</p>
                    
                    <div style="text-align: center; margin: 30px 0;">
                        <a href="${referenceUrl}" 
                           style="display: inline-block; background: #139639; color: white; padding: 15px 30px; text-decoration: none; border-radius: 5px; font-weight: bold; font-size: 16px;">
                            Complete Reference Form
                        </a>
                    </div>
                    
                    <p>If you experience any difficulties accessing or completing the form, please contact our HR team directly at <a href="mailto:hr@letscareall.org.uk" style="color: #267FBA; font-weight: 600;">hr@letscareall.org.uk</a>, and we will be happy to assist you.</p>
                    
                    <p>If you are unable to complete the reference online, please contact our HR team at <a href="mailto:hr@letscareall.org.uk" style="color: #267FBA; font-weight: 600;">hr@letscareall.org.uk</a> to request a manual copy of the reference form. The completed form may then be returned to us by email or post at: Lets Care All LTD Fairlawn, First Floor Office High Street, Southall, England, UB1 3HB</p>
                    
                    <p style="font-size: 12px; color: #666; margin-top: 20px;">
                        <strong>Note:</strong> Please note that this <span style="color: #C0392B; font-weight: 700;">link will expire in 7 days</span>. If you have any questions or require further information, please contact us at <a href="mailto:hr@letscareall.org.uk" style="color: #267FBA; font-weight: 600;">hr@letscareall.org.uk</a>
                    </p>
                    
                    <p>It should also be noted that, under Data Protection legislation, applicants may request access to information held about them.</p>
                    
                    <p style="margin-top: 30px;">Thank you for your cooperation and assistance. We would greatly appreciate a prompt response.</p>
                    
                    <p style="margin-top: 30px; color: #139639; font-weight: 600;">Kind regards,</p>
                    <p style="margin: 0;">
                        <span style="color: #267FBA; font-weight: 700;">Dalia Elsadany</span>
                        <span style="color: #333;"> | </span>
                        <span style="color: #139639; font-weight: 600;">HR &amp; Recruitment Manager</span>
                        <span style="color: #333;"> For and on behalf of </span>
                        <span style="color: #139639; font-weight: 600;">Lets Care All</span>
                        <span style="color: #333;"> | </span>
                        <a href="tel:+442038024114" style="color: #267FBA; text-decoration: none; font-weight: 600;">+44 (0) 20 3802 4114</a>
                        <span style="color: #333;"> | </span>
                        <a href="https://www.letscareall.org.uk" style="color: #267FBA; text-decoration: none; font-weight: 600;">www.letscareall.org.uk</a>
                    </p>
                    <p style="font-size: 11px; color: #333; margin-top: 12px;">
                        <strong>Lets Care All LTD. is a limited company registered in England and Wales with a registered number: 10468582. Registered office: Fairlawn, First Floor Office High Street, Southall, England, UB1 3HB.</strong>
                    </p>
                </div>
            `;

        // Approved Character Reference (personal) template
        const personalHtml = `
                <div style="font-family: Arial, sans-serif; padding: 20px; color: #333; max-width: 600px;">
                    <div style="background: linear-gradient(135deg, #139639 0%, #0e7a2d 100%); padding: 20px; text-align: center; margin-bottom: 30px;">
                        <h1 style="color: white; margin: 0; font-size: 24px;">LETS CARE ALL</h1>
                        <p style="color: rgba(255,255,255,0.9); margin: 5px 0 0 0;">Character Reference Request</p>
                    </div>
                    
                    <p>Dear Sir/Madam,</p>
                    
                    <p>You have been listed as a referee for <strong>${candidateName}</strong>, who has applied for a Care Worker (Care Staff) position with Lets Care All Ltd.</p>
                    
                    <p>We would be grateful if you could complete the Character Reference Request Form using the secure link provided below. Your response will be treated in strict confidence and processed in accordance with our Data Protection Policies and the General Data Protection Regulation (GDPR).</p>
                    
                    <div style="text-align: center; margin: 30px 0;">
                        <a href="${referenceUrl}" 
                           style="display: inline-block; background: #139639; color: white; padding: 15px 30px; text-decoration: none; border-radius: 5px; font-weight: bold; font-size: 16px;">
                            Complete Reference Form
                        </a>
                    </div>
                    
                    <p>If you experience any difficulties accessing or completing the form, please contact our HR team directly at <a href="mailto:hr@letscareall.org.uk" style="color: #267FBA; font-weight: 600;">hr@letscareall.org.uk</a>, and we will be happy to assist you.</p>
                    
                    <p>If you are unable to complete the reference online, please contact our HR team at <a href="mailto:hr@letscareall.org.uk" style="color: #267FBA; font-weight: 600;">hr@letscareall.org.uk</a> to request a manual copy of the reference form. The completed form may then be returned to us by email or post at: Lets Care All LTD Fairlawn, First Floor Office High Street, Southall, England, UB1 3HB</p>
                    
                    <p style="font-size: 12px; color: #666; margin-top: 20px;">
                        <strong>Note:</strong> Please note that this <span style="color: #C0392B; font-weight: 700;">link will expire in 7 days</span>. If you have any questions or require further information, please contact us at <a href="mailto:hr@letscareall.org.uk" style="color: #267FBA; font-weight: 600;">hr@letscareall.org.uk</a>
                    </p>
                    
                    <p>It should also be noted that, under Data Protection legislation, applicants may request access to information held about them.</p>
                    
                    <p style="margin-top: 30px;">Thank you for your cooperation and assistance. We would greatly appreciate a prompt response.</p>
                    
                    <p style="margin-top: 30px; color: #139639; font-weight: 600;">Kind regards,</p>
                    <p style="margin: 0;">
                        <span style="color: #267FBA; font-weight: 700;">Dalia Elsadany</span>
                        <span style="color: #333;"> | </span>
                        <span style="color: #139639; font-weight: 600;">HR &amp; Recruitment Manager</span>
                        <span style="color: #333;"> For and on behalf of </span>
                        <span style="color: #139639; font-weight: 600;">Lets Care All</span>
                        <span style="color: #333;"> | </span>
                        <a href="tel:+442038024114" style="color: #267FBA; text-decoration: none; font-weight: 600;">+44 (0) 20 3802 4114</a>
                        <span style="color: #333;"> | </span>
                        <a href="https://www.letscareall.org.uk" style="color: #267FBA; text-decoration: none; font-weight: 600;">www.letscareall.org.uk</a>
                    </p>
                    <p style="font-size: 11px; color: #333; margin-top: 12px;">
                        <strong>Lets Care All LTD. is a limited company registered in England and Wales with a registered number: 10468582. Registered office: Fairlawn, First Floor Office High Street, Southall, England, UB1 3HB.</strong>
                    </p>
                </div>
            `;

        const mailOptions = {
            from: `"Lets Care All" <${process.env.EMAIL_USER || 'references@letscareall.org.uk'}>`,
            to: toEmail,
            cc: this.resolveCc(toEmail),
            subject: isPersonal
                ? 'Character Reference Request'
                : 'Professional Reference Request',
            html: isPersonal ? personalHtml : professionalHtml,
        };

        try {
            const info = await this.transporter.sendMail(mailOptions);
            this.scheduleSaveToSent(mailOptions);
            console.log('Reference link email sent: %s', info.messageId);
            return info;
        } catch (error) {
            this.logNodemailerError('sendReferenceLinkEmail', error);
            throw new Error('Failed to send reference link email');
        }
    }

    async sendReferenceReminderEmail(
        toEmail: string,
        referenceUrl: string,
        candidateName: string,
        referenceType: string,
        reminderNumber: number,
    ) {
        const mailOptions = {
            from: `"Lets Care All" <${process.env.EMAIL_USER || 'references@letscareall.org.uk'}>`,
            to: toEmail,
            cc: this.resolveCc(toEmail),
            subject: 'Reference Request \u2013 Reminder',
            html: `
                <div style="font-family: Arial, sans-serif; padding: 20px; color: #333; max-width: 600px;">
                    <div style="background: linear-gradient(135deg, #139639 0%, #0e7a2d 100%); padding: 20px; text-align: center; margin-bottom: 30px;">
                        <h1 style="color: white; margin: 0; font-size: 24px;">LETS CARE ALL</h1>
                        <p style="color: rgba(255,255,255,0.9); margin: 5px 0 0 0;">Reference Request &ndash; Reminder</p>
                    </div>
                    
                    <p>Dear Sir/Madam,</p>
                    
                    <p>We recently contacted you about providing a reference for <strong>${candidateName}</strong>, but we have yet to receive your response. This is reminder ${reminderNumber} of 4.</p>
                    
                    <p>We appreciate your attention to this request. Should you have any questions, do not hesitate to contact us.</p>
                    
                    <p>I would be grateful if you could complete the reference at your earliest convenience.</p>
                    
                    <div style="text-align: center; margin: 30px 0;">
                        <a href="${referenceUrl}" 
                           style="display: inline-block; background: #139639; color: white; padding: 15px 30px; text-decoration: none; border-radius: 5px; font-weight: bold; font-size: 16px;">
                            Complete Reference Form
                        </a>
                    </div>
                    
                    <p style="margin-top: 30px;">Thank you in advance for your assistance.</p>
                    
                    <p style="margin-top: 30px; color: #139639; font-weight: 600;">Kind regards,</p>
                    <p style="margin: 0;">
                        <span style="color: #267FBA; font-weight: 700;">Dalia Elsadany</span>
                        <span style="color: #333;"> | </span>
                        <span style="color: #139639; font-weight: 600;">HR &amp; Recruitment Manager</span>
                        <span style="color: #333;"> For and on behalf of </span>
                        <span style="color: #139639; font-weight: 600;">Lets Care All</span>
                        <span style="color: #333;"> | </span>
                        <a href="tel:+442038024114" style="color: #267FBA; text-decoration: none; font-weight: 600;">+44 (0) 20 3802 4114</a>
                        <span style="color: #333;"> | </span>
                        <a href="https://www.letscareall.org.uk" style="color: #267FBA; text-decoration: none; font-weight: 600;">www.letscareall.org.uk</a>
                    </p>
                    <p style="font-size: 11px; color: #333; margin-top: 12px;">
                        <strong>Lets Care All LTD. is a limited company registered in England and Wales with a registered number: 10468582. Registered office: Fairlawn, First Floor Office High Street, Southall, England, UB1 3HB.</strong>
                    </p>
                </div>
            `,
        };

        try {
            const info = await this.transporter.sendMail(mailOptions);
            this.scheduleSaveToSent(mailOptions);
            console.log(`Reference reminder email #${reminderNumber} sent: %s`, info.messageId);
            return info;
        } catch (error) {
            this.logNodemailerError('sendReferenceReminderEmail', error);
            throw new Error('Failed to send reference reminder email');
        }
    }

    async sendReviewScheduleEmail(
        toEmail: string,
        payload: {
            formType: string;
            staffName: string;
            reviewDate: string;
            notes?: string;
        },
        caller = 'sendReviewScheduleEmail',
    ) {
        const formLabel =
            payload.formType === 'appraisal'
                ? 'Appraisal'
                : payload.formType === 'supervision'
                  ? 'Supervision'
                  : 'Review';

        const mailOptions = {
            from: `"Lets Care All" <${process.env.EMAIL_USER || 'references@letscareall.org.uk'}>`,
            to: toEmail,
            cc: this.resolveCc(toEmail),
            subject: `${formLabel} scheduled - Lets Care All`,
            html: buildReviewScheduleEmailHtml(payload, caller, (message) => this.logger.warn(message)),
        };

        try {
            const info = await this.transporter.sendMail(mailOptions);
            this.scheduleSaveToSent(mailOptions);
            console.log('Review schedule email sent: %s', info.messageId);
            return info;
        } catch (error) {
            this.logNodemailerError('sendReviewScheduleEmail', error);
            throw new Error('Failed to send review schedule email');
        }
    }
}

export function buildReviewScheduleEmailHtml(
    payload: {
        formType: string;
        staffName: string;
        reviewDate: string;
        notes?: string;
    },
    caller = 'sendReviewScheduleEmail',
    warn: (message: string) => void = (message) => console.warn(message),
): string {
    const formLabel =
        payload.formType === 'appraisal'
            ? 'Appraisal'
            : payload.formType === 'supervision'
              ? 'Supervision'
              : 'Review';
    const notesBlock = reviewScheduleNotesBlock(payload.notes, caller, warn);

    return `
                <div style="font-family: Arial, sans-serif; padding: 20px; color: #333; max-width: 600px;">
                    <div style="background: linear-gradient(135deg, #139639 0%, #0e7a2d 100%); padding: 20px; text-align: center; margin-bottom: 24px;">
                        <h1 style="color: white; margin: 0; font-size: 22px;">LETS CARE ALL</h1>
                        <p style="color: rgba(255,255,255,0.9); margin: 6px 0 0 0;">${escapeHtml(formLabel)} Scheduled</p>
                    </div>
                    <p>Hello ${escapeHtml(payload.staffName || '')},</p>
                    <p>Your <strong>${escapeHtml(formLabel.toLowerCase())}</strong> has been scheduled for <strong>${escapeHtml(formatDateLongGB(payload.reviewDate, ''))}</strong>.</p>
                    ${notesBlock}
                    <p>Please log in to the HR platform for full details.</p>
                    <p style="margin-top: 24px;">Regards,<br/><strong>Lets Care All HR Team</strong></p>
                </div>
            `;
}

function reviewScheduleNotesBlock(
    notes: string | undefined,
    caller: string,
    warn: (message: string) => void,
): string {
    const value = (notes ?? '').trim();
    if (!value) return '';
    if (value.startsWith('{') || value.startsWith('[') || parsesAsJson(value)) {
        warn(`Suppressed review-schedule notes that are not plain text (caller: ${caller})`);
        return '';
    }
    return `<p><strong>Notes:</strong><br/>${escapeHtml(value).replace(/\n/g, '<br/>')}</p>`;
}

function parsesAsJson(value: string): boolean {
    try {
        JSON.parse(value);
        return true;
    } catch {
        return false;
    }
}

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}
