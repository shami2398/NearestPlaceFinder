import { generateDrivers } from '@npf/core';
import { Router } from 'express';
import { ApiError } from '../http/errors';
import { parseDatasetOptions, parseDriverUpdate, parseNewDriver } from '../http/requests';
import { MAX_DRIVERS, type DriverStore } from '../services/driverStore';

export function driverRoutes(store: DriverStore): Router {
  const router = Router();

  const counts = () => {
    const drivers = store.all();
    const availableCount = drivers.filter((d) => d.status === 'available').length;
    return { count: drivers.length, availableCount };
  };

  router.get('/drivers', (_req, res) => {
    res.json({ ...counts(), drivers: store.all() });
  });

  router.post('/drivers', (req, res) => {
    const driver = parseNewDriver(req.body);
    if (store.find(driver.id)) {
      throw new ApiError(
        409,
        'DRIVER_EXISTS',
        `Driver "${driver.id}" already exists. Use PATCH to update it`,
      );
    }
    if (store.isFull) {
      throw new ApiError(409, 'DATASET_FULL', `The limit of ${MAX_DRIVERS} drivers is reached`);
    }
    store.save(driver);
    res.status(201).json({ driver });
  });

  router.patch('/drivers/:id', (req, res) => {
    const current = store.find(req.params.id);
    if (!current) {
      throw new ApiError(404, 'DRIVER_NOT_FOUND', `No driver with id "${req.params.id}"`);
    }
    const driver = parseDriverUpdate(req.body, current);
    store.save(driver);
    res.json({ driver });
  });

  /** Replaces every driver with a generated dataset. */
  router.post('/datasets', (req, res) => {
    const options = parseDatasetOptions(req.body);
    store.replaceAll(generateDrivers(options));
    res.status(201).json({ ...counts(), options });
  });

  return router;
}
