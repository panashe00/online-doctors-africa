import { getRequestConfig } from 'next-intl/server';
import messages from '../messages/en.json';

// Add supported locales here when translations are available.
export default getRequestConfig(async () => ({ locale: 'en', timeZone: 'UTC', messages }));
