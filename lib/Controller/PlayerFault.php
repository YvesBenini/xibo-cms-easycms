<?php
/*
 * Xibo Digital Signage
 * Copyright (C) 2006-2026 Xibo Signage Ltd
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published
 * by the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program. If not, see <https://www.gnu.org/licenses/>.
 *
 * This program is also available under a commercial licence from
 * Xibo Signage Ltd. See https://xibosignage.com/terms
 */

namespace Xibo\Controller;

use Slim\Http\Response as Response;
use Slim\Http\ServerRequest as Request;
use Xibo\Factory\DisplayFactory;
use Xibo\Factory\PlayerFaultFactory;
use Xibo\Support\Exception\AccessDeniedException;
use Xibo\Support\Exception\NotFoundException;

class PlayerFault extends Base
{
    /** @var PlayerFaultFactory */
    private $playerFaultFactory;

    /** @var DisplayFactory */
    private $displayFactory;

    /**
     * PlayerFault constructor.
     * @param PlayerFaultFactory $playerFaultFactory
     * @param DisplayFactory $displayFactory
     */
    public function __construct(PlayerFaultFactory $playerFaultFactory, DisplayFactory $displayFactory)
    {
        $this->playerFaultFactory = $playerFaultFactory;
        $this->displayFactory = $displayFactory;
    }

    /**
     * @param Request $request
     * @param Response $response
     * @param int $displayId
     * @return Response
     * @throws \Xibo\Support\Exception\ControllerNotImplemented
     * @throws \Xibo\Support\Exception\GeneralException
     * @throws AccessDeniedException
     */
    public function grid(Request $request, Response $response, int $displayId) : Response
    {
        $parsedParams = $this->getSanitizer($request->getQueryParams());

        // Faults are only for users who can view the display they belong to. Faults across
        // all displays are not filtered by display permissions, so they are for super admins.
        if (!$this->getUser()->isSuperAdmin()) {
            if ($displayId == null) {
                throw new AccessDeniedException();
            }

            try {
                $this->displayFactory->getById($displayId, false, false);
            } catch (NotFoundException) {
                throw new AccessDeniedException();
            }
        }

        if ($displayId != null) {
            $playerFaults = $this->playerFaultFactory->getByDisplayId($displayId, $this->gridRenderSort($parsedParams));
        } else {
            $filter = [
                'code' => $parsedParams->getInt('code'),
                'incidentDt' => $parsedParams->getDate('incidentDt'),
                'displayId' => $parsedParams->getInt('displayId')
            ];

            $playerFaults = $this->playerFaultFactory->query($this->gridRenderSort($parsedParams), $this->gridRenderFilter($filter, $parsedParams));
        }

        $this->getState()->template = 'grid';
        $this->getState()->recordsTotal = $this->playerFaultFactory->countLast();
        $this->getState()->setData($playerFaults);

        return $this->render($request, $response);
    }
}
