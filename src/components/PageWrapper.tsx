import { motion } from 'framer-motion';
import { useLocation } from 'react-router-dom';

export const PageWrapper = ({ children }: { children: React.ReactNode }) => {
    const location = useLocation();
    const dashboardFit =
        location.pathname === '/dashboard' || location.pathname === '/dashboard/';

    return (
        <motion.div
            className={dashboardFit ? 'page-wrapper-fit' : undefined}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{
                duration: 0.4,
                ease: [0.4, 0, 0.2, 1],
            }}
            style={{
                width: '100%',
                minHeight: dashboardFit ? 0 : '100%',
                height: dashboardFit ? '100%' : undefined,
                maxHeight: dashboardFit ? '100%' : undefined,
                overflow: dashboardFit ? 'hidden' : undefined,
            }}
        >
            {children}
        </motion.div>
    );
};
