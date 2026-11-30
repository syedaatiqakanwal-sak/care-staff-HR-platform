import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    Box,
    Stack,
    Title,
    Text,
    Button,
    Group,
    Anchor,
    Paper,
    TextInput,
    PasswordInput,
} from '@mantine/core';
import { Mail, Lock, Check, X } from 'lucide-react';
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion';
import { notifications } from '@mantine/notifications';
import axios from 'axios';
import { setSessionFromLogin } from '../utils/auth';

const BRAND_GREEN = '#139639';
const BRAND_BLUE = '#267FBA';
const SIGN_IN_GREEN = '#2d7a4f';
const MINT = '#a8f0c6';
const HERO_IMAGE = "/build-assets/login-bg.webp";
const LOGO_SRC = '/build-assets/lca-logo.webp';

const ease = 'easeInOut' as const;

function loginErrorMessage(error: unknown): string {
    if (!axios.isAxiosError(error)) {
        return 'Login failed. Please try again.';
    }
    if (!error.response) {
        return 'Cannot reach the server (network error). If you are on a dev machine, start the API on port 3000 (e.g. cd backend && npm run start:dev).';
    }
    const status = error.response.status;
    if (status === 502 || status === 503 || status === 504) {
        return 'The login service is unavailable: the reverse proxy could not reach the API. On the server, confirm the Nest process is running (e.g. pm2 status) and nginx upstream matches the API port.';
    }
    const raw = error.response.data?.message ?? error.response.data?.error;
    if (Array.isArray(raw)) return raw.join(' ');
    if (typeof raw === 'string') return raw;
    return 'Login failed. Please check your email and password.';
}

function DeveloperBadge({ light = true }: { light?: boolean }) {
    return (
        <Group gap={4}>
            <Text size="xs" c={light ? 'rgba(255,255,255,0.92)' : BRAND_GREEN} fw={600}>
                Developer
            </Text>
            <Anchor
                href="https://pk.linkedin.com/in/syeda-atiqa-kanwal-838490390?trk=people-guest_people_search-card"
                target="_blank"
                style={{ display: 'inline-flex', alignItems: 'center' }}
                aria-label="LinkedIn profile"
            >
                <Box
                    style={{
                        width: 16,
                        height: 16,
                        backgroundColor: '#0A66C2',
                        borderRadius: 3,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        lineHeight: 1,
                    }}
                >
                    <Text
                        size="xs"
                        fw={900}
                        c="white"
                        style={{
                            fontFamily: 'Inter, system-ui, sans-serif',
                            fontSize: 9,
                        }}
                    >
                        in
                    </Text>
                </Box>
            </Anchor>
        </Group>
    );
}

function FooterBar() {
    return (
        <Box
            px={{ base: 16, sm: 28 }}
            py={12}
            style={{
                zIndex: 3,
                position: 'relative',
                width: '100%',
                background: 'rgba(112, 119, 131, 0.35)',
                backdropFilter: 'blur(10px)',
                WebkitBackdropFilter: 'blur(10px)',
                borderTop: '1px solid rgba(255, 255, 255, 0.18)',
            }}
        >
            <Group justify="space-between" gap={10} wrap="wrap">
                <Text size="xs" c="rgba(255,255,255,0.92)">
                    © 2026 Lets Care All Ltd. All rights reserved.
                </Text>
                <DeveloperBadge />
            </Group>
        </Box>
    );
}

const glassInputStyles = {
    label: { color: '#ffffff', fontWeight: 600 },
    input: {
        background: 'transparent',
        color: '#ffffff',
        border: '1px solid rgba(255,255,255,0.55)',
        '::placeholder': { color: 'rgba(255,255,255,0.55)' },
    },
} as const;

type LandingPageProps = {
    /** When true (e.g. /login route), open directly on the login panel. */
    initialShowLogin?: boolean;
};

export const LandingPage = ({ initialShowLogin = false }: LandingPageProps) => {
    const [showLogin, setShowLogin] = useState(initialShowLogin);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            const response = await axios.post('/api/v1/auth/login/admin', {
                email,
                password,
            });

            setSessionFromLogin(response.data);

            notifications.show({
                title: 'Welcome Back!',
                message: 'Successfully logged in.',
                color: BRAND_BLUE,
                icon: <Check size={16} />,
            });
            navigate('/dashboard');
        } catch (error: unknown) {
            console.error('Login failed:', error);
            notifications.show({
                title: 'Login Failed',
                message: loginErrorMessage(error),
                color: 'red',
                icon: <X size={16} />,
            });
        } finally {
            setLoading(false);
        }
    };

    return (
        <LayoutGroup>
            <Box
                style={{
                    position: 'relative',
                    width: '100vw',
                    height: '100vh',
                    overflow: 'hidden',
                }}
            >
                {/* Persistent full-page hero — never unmounts */}
                <Box
                    aria-hidden
                    style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundImage: `url('${HERO_IMAGE}')`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center top',
                        zIndex: 0,
                    }}
                />

                <Box
                    style={{
                        position: 'relative',
                        zIndex: 1,
                        display: 'flex',
                        flexDirection: 'column',
                        width: '100%',
                        height: '100%',
                    }}
                >
                    <Box style={{ flex: 1, minHeight: 0, position: 'relative' }}>
                        <AnimatePresence mode="wait" initial={false}>
                            {!showLogin ? (
                                <motion.div
                                    key="splash"
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    exit={{ opacity: 0, x: -40 }}
                                    transition={{ duration: 0.45, ease }}
                                    style={{
                                        position: 'absolute',
                                        inset: 0,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        background: 'rgba(255,255,255,0.55)',
                                        padding: '24px 16px',
                                    }}
                                >
                                    <Stack align="center" gap={28} maw={560} w="100%">
                                        <motion.img
                                            layoutId="main-logo"
                                            src={LOGO_SRC}
                                            alt="Lets Care All Logo"
                                            transition={{ duration: 0.6, ease }}
                                            style={{
                                                height: 180,
                                                width: 'auto',
                                                borderRadius: '50%',
                                                boxShadow: '0 20px 40px rgba(0,0,0,0.15)',
                                            }}
                                        />

                                        <Stack align="center" gap={12}>
                                            <AnimatePresence mode="wait">
                                                <motion.div
                                                    key="splash-title"
                                                    initial={{ opacity: 0, y: 8 }}
                                                    animate={{ opacity: 1, y: 0 }}
                                                    exit={{ opacity: 0, y: -8 }}
                                                    transition={{ duration: 0.35, ease }}
                                                >
                                                    <Title
                                                        order={1}
                                                        ta="center"
                                                        size={48}
                                                        fw={900}
                                                        style={{
                                                            letterSpacing: '-2px',
                                                            lineHeight: 1,
                                                            background: `linear-gradient(135deg, ${BRAND_GREEN} 0%, ${BRAND_BLUE} 100%)`,
                                                            WebkitBackgroundClip: 'text',
                                                            WebkitTextFillColor: 'transparent',
                                                            paddingBottom: 8,
                                                        }}
                                                    >
                                                        Lets Care All
                                                    </Title>
                                                </motion.div>
                                            </AnimatePresence>

                                            <Text
                                                size="md"
                                                c={BRAND_GREEN}
                                                ta="center"
                                                fw={800}
                                                tt="uppercase"
                                                opacity={0.7}
                                                style={{ letterSpacing: '3px' }}
                                            >
                                                HR &amp; Compliance Portal
                                            </Text>
                                            <Text size="md" c="dimmed" ta="center" fw={600} maw={500} mt="md">
                                                Empowering health professionals with a seamless, compassionate, and
                                                efficient digital care management experience.
                                            </Text>
                                        </Stack>

                                        <Button
                                            size="md"
                                            radius="xl"
                                            fullWidth
                                            maw={400}
                                            onClick={() => setShowLogin(true)}
                                            style={{
                                                height: 52,
                                                background: `linear-gradient(135deg, ${BRAND_GREEN} 0%, ${BRAND_BLUE} 100%)`,
                                                boxShadow: '0 10px 25px rgba(19, 150, 57, 0.3)',
                                                fontSize: '16px',
                                                fontWeight: 900,
                                            }}
                                        >
                                            Enter Portal
                                        </Button>
                                    </Stack>
                                </motion.div>
                            ) : (
                                <motion.div
                                    key="login"
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    exit={{ opacity: 0 }}
                                    transition={{ duration: 0.35, ease }}
                                    style={{
                                        position: 'absolute',
                                        inset: 0,
                                        display: 'flex',
                                        flexDirection: 'row',
                                    }}
                                >
                                    {/* LEFT — welcome copy (transparent over hero) */}
                                    <motion.div
                                        initial={{ x: -60, opacity: 0 }}
                                        animate={{ x: 0, opacity: 1 }}
                                        transition={{ duration: 0.6, ease }}
                                        style={{
                                            flex: '1 1 50%',
                                            minWidth: 0,
                                            height: '100%',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            justifyContent: 'center',
                                            padding: '48px 56px',
                                            background: 'transparent',
                                        }}
                                    >
                                        <Box maw={600}>
                                            <motion.img
                                                layoutId="main-logo"
                                                src={LOGO_SRC}
                                                alt="Lets Care All Logo"
                                                transition={{ duration: 0.6, ease }}
                                                style={{
                                                    height: 140,
                                                    width: 'auto',
                                                    borderRadius: '50%',
                                                    display: 'block',
                                                    marginBottom: 28,
                                                    boxShadow: '0 12px 28px rgba(0,0,0,0.25)',
                                                }}
                                            />

                                            <AnimatePresence mode="wait">
                                                <motion.div
                                                    key="login-title"
                                                    initial={{ opacity: 0, y: 10 }}
                                                    animate={{ opacity: 1, y: 0 }}
                                                    exit={{ opacity: 0 }}
                                                    transition={{ duration: 0.4, ease, delay: 0.15 }}
                                                >
                                                    <Title
                                                        order={1}
                                                        fw={900}
                                                        c="white"
                                                        style={{
                                                            fontSize: 'clamp(2.5rem, 4.5vw, 3.5rem)',
                                                            letterSpacing: '-1px',
                                                            lineHeight: 1.15,
                                                        }}
                                                    >
                                                        Welcome to Lets Care All
                                                    </Title>
                                                </motion.div>
                                            </AnimatePresence>

                                            <Text
                                                mt="md"
                                                fw={800}
                                                tt="uppercase"
                                                c={MINT}
                                                style={{ letterSpacing: '3px', fontSize: '1rem' }}
                                            >
                                                HR &amp; Compliance Portal
                                            </Text>
                                            <Text
                                                mt="lg"
                                                c="rgba(255,255,255,0.85)"
                                                fw={500}
                                                maw={520}
                                                style={{ lineHeight: 1.55, fontSize: '1.1rem' }}
                                            >
                                                Empowering health professionals with a seamless, compassionate, and
                                                efficient digital care management experience.
                                            </Text>
                                        </Box>
                                    </motion.div>

                                    {/* RIGHT — glass sign-in card */}
                                    <motion.div
                                        initial={{ x: 100, opacity: 0 }}
                                        animate={{ x: 0, opacity: 1 }}
                                        transition={{ duration: 0.6, ease, delay: 0.15 }}
                                        style={{
                                            flex: '1 1 50%',
                                            minWidth: 0,
                                            height: '100%',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            padding: '24px 28px',
                                            background: 'transparent',
                                        }}
                                    >
                                        <Paper
                                            w="100%"
                                            maw={420}
                                            bg="transparent"
                                            style={{
                                                background: 'rgba(255, 255, 255, 0.42)',
                                                backdropFilter: 'blur(18px)',
                                                WebkitBackdropFilter: 'blur(18px)',
                                                border: '1px solid rgba(255, 255, 255, 0.35)',
                                                borderRadius: 20,
                                                boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
                                                padding: '48px 40px',
                                            }}
                                        >
                                            <Stack align="center" gap={10} mb="lg">
                                                <Title order={2} ta="center" fw={800} c="white">
                                                    Sign In
                                                </Title>
                                            </Stack>

                                            <form onSubmit={handleLogin}>
                                                <Stack gap="md">
                                                    <TextInput
                                                        label="Email Address"
                                                        placeholder="name@example.com"
                                                        required
                                                        leftSection={<Mail size={16} color="#ffffff" />}
                                                        value={email}
                                                        onChange={(e) => setEmail(e.target.value)}
                                                        styles={glassInputStyles}
                                                    />
                                                    <PasswordInput
                                                        label="Password"
                                                        placeholder="Enter your password"
                                                        required
                                                        leftSection={<Lock size={16} color="#ffffff" />}
                                                        value={password}
                                                        onChange={(e) => setPassword(e.target.value)}
                                                        styles={{
                                                            ...glassInputStyles,
                                                            visibilityToggle: { color: 'rgba(255,255,255,0.85)' },
                                                            innerInput: {
                                                                color: '#ffffff',
                                                                '::placeholder': { color: 'rgba(255,255,255,0.55)' },
                                                            },
                                                        }}
                                                    />

                                                    <Group justify="flex-end">
                                                        <Anchor
                                                            component={Link}
                                                            to="/forgot-password"
                                                            size="xs"
                                                            c={MINT}
                                                            fw={600}
                                                        >
                                                            Forgot Password?
                                                        </Anchor>
                                                    </Group>

                                                    <Button
                                                        type="submit"
                                                        fullWidth
                                                        mt="sm"
                                                        radius={8}
                                                        size="md"
                                                        fw={700}
                                                        loading={loading}
                                                        style={{ background: SIGN_IN_GREEN, color: '#ffffff' }}
                                                    >
                                                        Sign In
                                                    </Button>
                                                </Stack>
                                            </form>
                                        </Paper>
                                    </motion.div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </Box>

                    <FooterBar />
                </Box>
            </Box>
        </LayoutGroup>
    );
};
