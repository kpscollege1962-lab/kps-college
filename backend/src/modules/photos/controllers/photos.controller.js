const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const s = require('../services/photos.service');

module.exports = {
  list: async (req, res) => res.json(ApiResponse.success('Photos', await s.listPhotos(matchedData(req)))),
  save: async (req, res) => res.json(ApiResponse.success('Photo saved', await s.savePhoto({ ...matchedData(req), file: req.file }))),
  remove: async (req, res) => res.json(ApiResponse.success('Photo removed', await s.removePhoto(matchedData(req)))),
};
