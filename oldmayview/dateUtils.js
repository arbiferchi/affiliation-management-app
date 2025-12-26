function formatDateTime(date = new Date()) {
    return date.toISOString()
        .replace('T', ' ')
        .slice(0, 19);
  }
  
  module.exports = {
    formatDateTime
  };