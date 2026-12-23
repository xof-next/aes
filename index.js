'use strict';

const { create, formats, version } = require('./src');

module.exports = create;
module.exports.create = create;
module.exports.formats = formats;
module.exports.version = version;
module.exports.default = create;