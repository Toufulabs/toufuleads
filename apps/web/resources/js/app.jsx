import './bootstrap';
import '../css/app.css';

import { createInertiaApp } from '@inertiajs/react';
import { createRoot } from 'react-dom/client';
import { LocaleProvider } from './i18n/LocaleContext';
import { ThemeProvider } from './i18n/ThemeContext';

const appName = import.meta.env.VITE_APP_NAME || 'ToufuLeads';

createInertiaApp({
    title: (title) => (title ? `${title} - ${appName}` : appName),
    resolve: (name) => {
        const pages = import.meta.glob('./Pages/**/*.jsx', { eager: true });
        return pages[`./Pages/${name}.jsx`];
    },
    setup({ el, App, props }) {
        createRoot(el).render(
            <ThemeProvider>
                <LocaleProvider>
                    <App {...props} />
                </LocaleProvider>
            </ThemeProvider>,
        );
    },
});
