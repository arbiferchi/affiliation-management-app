function formatDateTime(date = new Date()) {
    return date.toISOString()
        .replace('T', ' ')
        .slice(0, 19);
}

const CURRENT_TIMESTAMP = formatDateTime();
const CURRENT_USER = 'arbiferchi';

module.exports = {
    formatDateTime,
    CURRENT_TIMESTAMP,
    CURRENT_USER
};